// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20, IPriceSource, IHolderSink} from "./Interfaces.sol";

/// @title VantageTerritories
/// @notice 256 hex territories (4 sectors of 8x8) bought with ETH or VANTAGE at USD prices.
///         Takeover fees and owner deposits are shared with holders by weight and time held.
/// @dev    UNAUDITED. Built for testnet. USD values use 6 decimals; token price uses 18.
contract VantageTerritories {
    // ───────────────────────── Constants ─────────────────────────
    uint256 public constant TERRITORY_COUNT = 256;
    uint256 public constant SECTOR_SIZE = 64;
    uint256 private constant ROW = 8;

    uint256 public constant PRESALE_PRICE = 1e6; // $1
    uint256 public constant PRESALE_WALLET_LIMIT = 5;
    uint256 public constant PRICE_STEP_BPS = 2000; // +20% per acquisition
    uint256 public constant FEE_BPS = 500; // 5% of a takeover
    uint256 public constant REWARD_SHARE_BPS = 8000; // 80% of that fee
    uint256 public constant DROP_PERIOD = 1 days;
    uint256 public constant DROP_OFFSET = 2 hours; // rewards drop at 02:00 UTC
    uint256 public constant LEVEL_HOLD = 1 hours;
    // Reward weight by position. Per sector: 4 Core tiles, 12 Prime tiles around them, 48 Standard.
    uint256 public constant STANDARD_WEIGHT = 100;
    uint256 public constant PRIME_WEIGHT = 200;
    uint256 public constant CORE_WEIGHT = 300;
    uint256 public constant NEIGHBOR_WEIGHT = 10;
    uint256 private constant PRECISION = 1e18;
    uint256 private constant BPS = 10_000;

    // ───────────────────────── Types ─────────────────────────
    struct Territory {
        address owner;
        uint96 priceUsd; // takeover price once owned; unused while unowned
        uint32 count; // times acquired
        uint40 since; // when the current owner acquired it
    }

    struct Outpost {
        uint32 style; // packed cosmetic choices, decoded by the site
        bytes32 name; // up to 24 bytes of UTF-8
        bytes32 msg0; // message, up to 80 bytes across msg0..msg2
        bytes32 msg1;
        bytes32 msg2;
    }

    struct State {
        uint256 startTime;
        uint256 activationTime;
        uint256 level;
        uint256 candidateLevel;
        uint256 candidateSince;
        uint256 claimPriceUsd;
        uint256 totalWeight;
        uint256 rewardPot; // tokens waiting for the next drop
        uint256 nextDrop; // when the pot is due
        uint256 pendingHolderEth;
        uint256 paused;
        uint256 periodStart; // holding time counts from here to nextDrop
        uint256 dropWeightTime; // everyone's weight x seconds at nextDrop, if nothing changes
    }

    struct Account {
        uint256 weight;
        uint256 earned;
        uint256 ethCredit;
        uint256 tokenCredit;
        uint256 presaleClaims;
        uint256 dropWeightTime; // this wallet's weight x seconds at nextDrop, if nothing changes
    }

    /// @dev The record of one closed reward period.
    struct Drop {
        uint256 end;
        uint256 rate; // tokens per weight-second, scaled by PRECISION; 0 if nothing was paid
        uint256 cumulative; // running total of what one weight earned by holding whole periods
    }

    // ───────────────────────── Storage ─────────────────────────
    IERC20 public immutable token;
    IPriceSource public immutable priceSource;
    address public immutable treasury;
    uint256 public immutable startTime;
    uint256 public immutable activationTime;
    uint256 public immutable maxPriceAge;

    address public owner;
    bool public paused;
    address public rewarder; // reward contract: may deposit, and receives the holders' ETH. Set once.

    uint256 public level;
    uint256 public candidateLevel;
    uint256 public candidateSince;

    mapping(uint256 => Territory) private _territories;
    mapping(uint256 => Outpost) private _outposts;
    mapping(uint256 => uint256) private _outpostStamp; // territory.count when saved

    mapping(address => uint256) public presaleClaims;
    mapping(address => uint256) public ethCredit;
    mapping(address => uint256) public tokenCredit;
    uint256 public pendingHolderEth; // holders' ETH that hasn't reached the reward contract yet

    uint256 public totalWeight;
    mapping(address => uint256) public weightOf;
    uint256 public rewardPot;
    uint256 public nextDrop;
    // Rewards are split by weight x time held within each period.
    uint256 private _period; // id of the open period
    uint256 private _periodStart;
    uint256 private _totalWeightTime; // open period, counted up to _countedTo
    uint256 private _countedTo;
    uint256 private _cumulative;
    mapping(uint256 => Drop) private _drops;
    mapping(address => uint256) private _periodOf; // period the wallet was last counted in
    mapping(address => uint256) private _weightTime;
    mapping(address => uint256) private _countedAt;
    mapping(address => uint256) private _accrued;

    uint256 private _lock = 1;

    // ───────────────────────── Events ─────────────────────────
    event TerritoryAcquired(
        uint256 indexed territoryId,
        address indexed buyer,
        address indexed previousOwner,
        bool paidInToken,
        uint256 priceUsd,
        uint256 paid,
        uint256 fee,
        uint256 nextPriceUsd
    );
    event OutpostSaved(uint256 indexed territoryId, address indexed owner);
    event RewardAdded(address indexed from, uint256 amount, uint256 dropTime);
    event RewardDropped(uint256 indexed dropTime, uint256 amount, uint256 totalWeightTime);
    event RewardClaimed(address indexed account, uint256 amount);
    event Withdrawal(address indexed account, bool isToken, uint256 amount);
    event HolderEthForwarded(address indexed rewarder, uint256 amount);
    event LevelUnlocked(uint256 level, uint256 claimPriceUsd);
    event PausedSet(bool paused);
    event RewarderSet(address indexed rewarder);
    event OwnershipTransferred(address indexed from, address indexed to);

    // ───────────────────────── Errors ─────────────────────────
    error NotOwner();
    error Paused();
    error NotStarted();
    error BadTerritory();
    error AlreadyYours();
    error PresaleNoTakeover();
    error PresaleLimit();
    error PriceExceedsMax();
    error Underpaid();
    error BadPrice();
    error TransferFailed();
    error NothingToWithdraw();
    error NotTerritoryOwner();
    error TextTooLong();
    error Reentrancy();
    error BadConfig();
    error RewarderAlreadySet();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(
        IERC20 token_,
        IPriceSource priceSource_,
        address treasury_,
        uint256 startTime_,
        uint256 presaleDuration_,
        uint256 maxPriceAge_
    ) {
        if (
            address(token_) == address(0) || address(priceSource_) == address(0)
                || treasury_ == address(0) || presaleDuration_ == 0 || maxPriceAge_ == 0
        ) revert BadConfig();
        token = token_;
        priceSource = priceSource_;
        treasury = treasury_;
        startTime = startTime_ == 0 ? block.timestamp : startTime_;
        activationTime = (startTime_ == 0 ? block.timestamp : startTime_) + presaleDuration_;
        maxPriceAge = maxPriceAge_;
        owner = msg.sender;
        // The first drop is the first 02:00 UTC after the presale. Presale time doesn't count.
        nextDrop = dropAfter(activationTime);
        _periodStart = activationTime;
        _countedTo = activationTime;
    }

    // ───────────────────────── Pricing ─────────────────────────
    function levelPrice(uint256 l) public pure returns (uint256) {
        if (l == 0) return 1e6;
        if (l == 1) return 3e6;
        if (l == 2) return 5e6;
        return 8e6;
    }

    function levelForMarketCap(uint256 capUsd) public pure returns (uint256) {
        if (capUsd >= 1_000_000e6) return 3;
        if (capUsd >= 500_000e6) return 2;
        if (capUsd >= 100_000e6) return 1;
        return 0;
    }

    function claimPriceUsd() public view returns (uint256) {
        return block.timestamp < activationTime ? PRESALE_PRICE : levelPrice(level);
    }

    function priceUsdOf(uint256 id) public view returns (uint256) {
        if (id >= TERRITORY_COUNT) revert BadTerritory();
        Territory storage t = _territories[id];
        return t.owner == address(0) ? claimPriceUsd() : t.priceUsd;
    }

    function _prices() private view returns (uint256 ethUsd, uint256 tokenUsd) {
        uint256 updatedAt;
        (ethUsd, tokenUsd, updatedAt) = priceSource.prices();
        if (ethUsd == 0 || tokenUsd == 0 || updatedAt > block.timestamp) revert BadPrice();
        if (block.timestamp - updatedAt > maxPriceAge) revert BadPrice();
    }

    /// @notice Current cost of a territory. Payment amounts round up.
    function quote(uint256 id) public view returns (uint256 usd, uint256 weiAmount, uint256 tokenAmount) {
        usd = priceUsdOf(id);
        (uint256 ethUsd, uint256 tokenUsd) = _prices();
        weiAmount = _divUp(usd * 1e18, ethUsd);
        tokenAmount = _divUp(usd * 1e30, tokenUsd);
    }

    function _divUp(uint256 a, uint256 b) private pure returns (uint256) {
        return (a + b - 1) / b;
    }

    /// @notice Anyone may sample the market cap. A higher level unlocks only after two or more
    ///         samples at least LEVEL_HOLD apart with no lower sample between them.
    /// @dev    Sampled, not continuous. A real launch needs a manipulation-resistant average price.
    function checkpoint() public {
        if (block.timestamp < activationTime) return;
        (, uint256 tokenUsd) = _prices();
        uint256 seen = levelForMarketCap(token.totalSupply() * tokenUsd / 1e30);
        if (seen <= level) {
            candidateLevel = 0;
            candidateSince = 0;
        } else if (candidateLevel == 0 || seen < candidateLevel) {
            candidateLevel = seen;
            candidateSince = block.timestamp;
        } else if (block.timestamp - candidateSince >= LEVEL_HOLD) {
            level = candidateLevel;
            emit LevelUnlocked(level, levelPrice(level));
            candidateLevel = seen > level ? seen : 0;
            candidateSince = seen > level ? block.timestamp : 0;
        }
    }

    // ───────────────────────── Acquisition ─────────────────────────
    function acquireWithEth(uint256 id, uint256 maxWei) external payable nonReentrant {
        (uint256 usd, uint256 cost,) = quote(id);
        if (cost > maxWei) revert PriceExceedsMax();
        if (msg.value < cost) revert Underpaid();
        if (msg.value > cost) ethCredit[msg.sender] += msg.value - cost;
        _acquire(id, usd, cost, false);
    }

    function acquireWithToken(uint256 id, uint256 maxAmount) external nonReentrant {
        (uint256 usd,, uint256 cost) = quote(id);
        if (cost > maxAmount) revert PriceExceedsMax();
        _pull(cost);
        _acquire(id, usd, cost, true);
    }

    function _acquire(uint256 id, uint256 usd, uint256 cost, bool inToken) private {
        if (paused) revert Paused();
        if (block.timestamp < startTime) revert NotStarted();
        Territory storage t = _territories[id];
        address prev = t.owner;
        if (prev == msg.sender) revert AlreadyYours();
        if (block.timestamp < activationTime) {
            if (prev != address(0)) revert PresaleNoTakeover();
            if (presaleClaims[msg.sender] >= PRESALE_WALLET_LIMIT) revert PresaleLimit();
            presaleClaims[msg.sender] += 1;
        }

        _moveWeight(id, prev, msg.sender);

        uint256 nextUsd = usd * (BPS + PRICE_STEP_BPS) / BPS;
        t.owner = msg.sender;
        t.priceUsd = uint96(nextUsd);
        t.count += 1;
        t.since = uint40(block.timestamp);

        uint256 fee = _split(prev, cost, inToken);
        emit TerritoryAcquired(id, msg.sender, prev, inToken, usd, cost, fee, nextUsd);
        checkpoint(); // affects the next buyer, never this one
    }

    /// @dev First claims go to the treasury. Takeovers pay the seller 95%.
    function _split(address prev, uint256 cost, bool inToken) private returns (uint256 fee) {
        mapping(address => uint256) storage credit = inToken ? tokenCredit : ethCredit;
        if (prev == address(0)) {
            credit[treasury] += cost;
            return 0;
        }
        fee = cost * FEE_BPS / BPS;
        uint256 toRewards = fee * REWARD_SHARE_BPS / BPS;
        credit[prev] += cost - fee;
        credit[treasury] += fee - toRewards;
        if (inToken) {
            _addReward(toRewards);
        } else {
            pendingHolderEth += toRewards;
            _forwardHolderEth();
        }
    }

    /// @dev Sends everything waiting to the reward contract. If it refuses, the ETH stays here for
    ///      later, so a broken reward contract can never block a takeover.
    function _forwardHolderEth() private {
        uint256 amount = pendingHolderEth;
        address to = rewarder;
        if (amount == 0 || to == address(0)) return;
        pendingHolderEth = 0;
        try IHolderSink(to).addGameEth{value: amount}() {
            emit HolderEthForwarded(to, amount);
        } catch {
            pendingHolderEth = amount;
        }
    }

    // ───────────────────────── Neighbors and weight ─────────────────────────
    /// @notice Hex neighbors inside the same sector (odd rows are shifted right).
    function neighborsOf(uint256 id) public pure returns (uint256[6] memory out, uint256 n) {
        if (id >= TERRITORY_COUNT) revert BadTerritory();
        uint256 first = id / SECTOR_SIZE * SECTOR_SIZE;
        uint256 r = (id - first) / ROW;
        uint256 c = (id - first) % ROW;
        if (c > 0) out[n++] = id - 1;
        if (c < ROW - 1) out[n++] = id + 1;
        bool odd = r % 2 == 1;
        // The second column touched in the rows above and below.
        bool hasSide = odd ? c < ROW - 1 : c > 0;
        if (r > 0) {
            out[n++] = id - ROW;
            if (hasSide) out[n++] = odd ? id - ROW + 1 : id - ROW - 1;
        }
        if (r < ROW - 1) {
            out[n++] = id + ROW;
            if (hasSide) out[n++] = odd ? id + ROW + 1 : id + ROW - 1;
        }
    }

    /// @notice A territory's own reward weight, fixed by where it sits on its sector's 8x8 board.
    function baseWeightOf(uint256 id) public pure returns (uint256) {
        if (id >= TERRITORY_COUNT) revert BadTerritory();
        uint256 r = (id % SECTOR_SIZE) / ROW;
        uint256 c = id % ROW;
        if (r >= 3 && r <= 4 && c >= 3 && c <= 4) return CORE_WEIGHT;
        if (r >= 2 && r <= 5 && c >= 2 && c <= 5) return PRIME_WEIGHT;
        return STANDARD_WEIGHT;
    }

    function _ownedNeighbors(uint256 id, address who) private view returns (uint256 k) {
        (uint256[6] memory ids, uint256 n) = neighborsOf(id);
        for (uint256 i; i < n; i++) {
            if (_territories[ids[i]].owner == who) k++;
        }
    }

    /// @dev Each adjacent pair adds NEIGHBOR_WEIGHT to both tiles, hence the factor of two.
    function _moveWeight(uint256 id, address from, address to) private {
        _updateRewards();
        if (from != address(0)) {
            _settle(from);
            uint256 lost = baseWeightOf(id) + 2 * NEIGHBOR_WEIGHT * _ownedNeighbors(id, from);
            weightOf[from] -= lost;
            totalWeight -= lost;
        }
        _settle(to);
        uint256 gained = baseWeightOf(id) + 2 * NEIGHBOR_WEIGHT * _ownedNeighbors(id, to);
        weightOf[to] += gained;
        totalWeight += gained;
    }

    // ───────────────────────── Rewards ─────────────────────────
    /// @notice The first 02:00 UTC strictly after `t`.
    function dropAfter(uint256 t) public pure returns (uint256) {
        return (t + DROP_PERIOD - DROP_OFFSET) / DROP_PERIOD * DROP_PERIOD + DROP_OFFSET;
    }

    /// @dev Closes a due period, then counts holding time up to now. It runs before every change of
    ///      weight, so even if nobody touches the contract for days, the split is still exact.
    function _updateRewards() private {
        if (block.timestamp >= nextDrop) _closePeriod();
        if (block.timestamp > _countedTo) {
            _totalWeightTime += totalWeight * (block.timestamp - _countedTo);
            _countedTo = block.timestamp;
        }
    }

    function _closePeriod() private {
        uint256 weightTime = _closingWeightTime();
        uint256 pot = rewardPot;
        uint256 rate;
        if (pot != 0 && weightTime != 0) {
            rate = pot * PRECISION / weightTime;
            rewardPot = 0;
            emit RewardDropped(nextDrop, pot, weightTime);
        }
        // If nobody held land in the period, the pot simply waits for the next one.
        _cumulative += rate * (nextDrop - _periodStart);
        _drops[_period] = Drop(nextDrop, rate, _cumulative);
        _period += 1;
        // Any later days that passed unnoticed had nothing in the pot, so they are skipped.
        nextDrop = dropAfter(block.timestamp);
        _periodStart = nextDrop - DROP_PERIOD;
        _totalWeightTime = 0;
        _countedTo = _periodStart;
    }

    /// @dev Weight x seconds of the open period at its drop, if weights stay as they are.
    function _closingWeightTime() private view returns (uint256) {
        return _totalWeightTime + totalWeight * (nextDrop - _countedTo);
    }

    /// @notice Optional. Records a due drop on-chain; balances are already correct without it.
    function processDrop() external {
        _updateRewards();
    }

    /// @dev What a wallet is owed from periods that closed since it was last counted, plus its
    ///      weight-time in the open period and the moment that figure runs up to. Its weight
    ///      cannot have changed since then, because every change counts it first.
    function _carried(address a) private view returns (uint256 gain, uint256 weightTime, uint256 from) {
        from = _countedAt[a] > activationTime ? _countedAt[a] : activationTime;
        uint256 id = _periodOf[a];
        if (id == _period) return (0, _weightTime[a], from);
        Drop storage d = _drops[id];
        uint256 w = weightOf[a];
        gain = ((_weightTime[a] + w * (d.end - from)) * d.rate + w * (_cumulative - d.cumulative)) / PRECISION;
        return (gain, 0, _periodStart);
    }

    /// @dev Call only after _updateRewards.
    function _settle(address a) private {
        (uint256 gain, uint256 weightTime, uint256 from) = _carried(a);
        _accrued[a] += gain;
        if (block.timestamp > from) weightTime += weightOf[a] * (block.timestamp - from);
        _weightTime[a] = weightTime;
        _countedAt[a] = block.timestamp;
        _periodOf[a] = _period;
    }

    /// @dev A due drop is paid first, so new money always waits for the following one.
    function _addReward(uint256 amount) private {
        _updateRewards();
        rewardPot += amount;
        emit RewardAdded(msg.sender, amount, nextDrop);
    }

    /// @notice Project deposit: exactly `amount` tokens join the pot for the next drop.
    function depositReward(uint256 amount) external nonReentrant {
        if (msg.sender != owner && msg.sender != rewarder) revert NotOwner();
        _pull(amount);
        _addReward(amount);
    }

    /// @notice Rewards ready to claim, including a drop that is due but not yet recorded.
    function earned(address a) public view returns (uint256) {
        (uint256 gain, uint256 weightTime, uint256 from) = _carried(a);
        uint256 total = _accrued[a] + gain;
        if (block.timestamp >= nextDrop && rewardPot != 0) {
            uint256 all = _closingWeightTime();
            if (all != 0) total += (weightTime + weightOf[a] * (nextDrop - from)) * (rewardPot * PRECISION / all) / PRECISION;
        }
        return total;
    }

    /// @notice A wallet's weight x seconds at the coming drop, if its territories don't change.
    ///         Its share of the pot is this divided by getState().dropWeightTime.
    function dropWeightTimeOf(address a) public view returns (uint256) {
        if (block.timestamp >= nextDrop) return weightOf[a] * DROP_PERIOD;
        (, uint256 weightTime, uint256 from) = _carried(a);
        return weightTime + weightOf[a] * (nextDrop - from);
    }

    function dropWeightTimes(address[] calldata who) external view returns (uint256[] memory list) {
        list = new uint256[](who.length);
        for (uint256 i; i < who.length; i++) list[i] = dropWeightTimeOf(who[i]);
    }

    function claimRewards() external nonReentrant {
        _updateRewards();
        _settle(msg.sender);
        uint256 amount = _accrued[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        _accrued[msg.sender] = 0;
        emit RewardClaimed(msg.sender, amount);
        _push(msg.sender, amount);
    }

    // ───────────────────────── Withdrawals ─────────────────────────
    function withdrawEth() external nonReentrant {
        uint256 amount = ethCredit[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        ethCredit[msg.sender] = 0;
        emit Withdrawal(msg.sender, false, amount);
        _sendEth(msg.sender, amount);
    }

    function withdrawToken() external nonReentrant {
        uint256 amount = tokenCredit[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        tokenCredit[msg.sender] = 0;
        emit Withdrawal(msg.sender, true, amount);
        _push(msg.sender, amount);
    }

    /// @notice Anyone may retry delivering holders' ETH. It can only go to the reward contract;
    ///         the owner has no way to withdraw it.
    function flushHolderEth() external nonReentrant {
        if (pendingHolderEth == 0 || rewarder == address(0)) revert NothingToWithdraw();
        _forwardHolderEth();
        if (pendingHolderEth != 0) revert TransferFailed();
    }

    function _sendEth(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @dev Rejects tokens that deliver less than requested (fee-on-transfer).
    function _pull(uint256 amount) private {
        uint256 beforeBal = token.balanceOf(address(this));
        if (!token.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        if (token.balanceOf(address(this)) - beforeBal != amount) revert TransferFailed();
    }

    function _push(address to, uint256 amount) private {
        if (!token.transfer(to, amount)) revert TransferFailed();
    }

    // ───────────────────────── Outposts ─────────────────────────
    function saveOutpost(uint256 id, Outpost calldata o) external {
        if (id >= TERRITORY_COUNT) revert BadTerritory();
        Territory storage t = _territories[id];
        if (t.owner != msg.sender) revert NotTerritoryOwner();
        // Name: 24 bytes. Message: 32 + 32 + 16 = 80 bytes.
        if (uint256(o.name) << 192 != 0 || uint256(o.msg2) << 128 != 0) revert TextTooLong();
        _outposts[id] = o;
        _outpostStamp[id] = t.count;
        emit OutpostSaved(id, msg.sender);
    }

    // ───────────────────────── Admin ─────────────────────────
    function setPaused(bool value) external onlyOwner {
        paused = value;
        emit PausedSet(value);
    }

    /// @notice Permanent. Holders can then check one address to see where their ETH goes.
    function setRewarder(address to) external onlyOwner {
        if (rewarder != address(0)) revert RewarderAlreadySet();
        if (to.code.length == 0 || IHolderSink(to).game() != address(this)) revert BadConfig();
        rewarder = to;
        emit RewarderSet(to);
    }

    function transferOwnership(address to) external onlyOwner {
        if (to == address(0)) revert BadConfig();
        emit OwnershipTransferred(owner, to);
        owner = to;
    }

    // ───────────────────────── Reads ─────────────────────────
    /// @dev A drop that is due counts as done, even if no transaction has recorded it yet.
    function getState() external view returns (State memory s) {
        s.startTime = startTime;
        s.activationTime = activationTime;
        s.level = level;
        s.candidateLevel = candidateLevel;
        s.candidateSince = candidateSince;
        s.claimPriceUsd = claimPriceUsd();
        s.totalWeight = totalWeight;
        s.pendingHolderEth = pendingHolderEth;
        s.paused = paused ? 1 : 0;
        if (block.timestamp < nextDrop) {
            s.rewardPot = rewardPot;
            s.nextDrop = nextDrop;
            s.periodStart = _periodStart;
            s.dropWeightTime = _closingWeightTime();
        } else {
            s.rewardPot = _closingWeightTime() == 0 ? rewardPot : 0;
            s.nextDrop = dropAfter(block.timestamp);
            s.periodStart = s.nextDrop - DROP_PERIOD;
            s.dropWeightTime = totalWeight * DROP_PERIOD;
        }
    }

    function getAccount(address a) external view returns (Account memory) {
        return Account(weightOf[a], earned(a), ethCredit[a], tokenCredit[a], presaleClaims[a], dropWeightTimeOf(a));
    }

    function getTerritories(uint256 start, uint256 size) external view returns (Territory[] memory list) {
        uint256 end = _end(start, size);
        list = new Territory[](end - start);
        uint256 claim = claimPriceUsd();
        for (uint256 i = start; i < end; i++) {
            Territory memory t = _territories[i];
            if (t.owner == address(0)) t.priceUsd = uint96(claim);
            list[i - start] = t;
        }
    }

    /// @notice Outposts saved before the latest takeover read as empty.
    function getOutposts(uint256 start, uint256 size) external view returns (Outpost[] memory list) {
        uint256 end = _end(start, size);
        list = new Outpost[](end - start);
        for (uint256 i = start; i < end; i++) {
            uint256 stamp = _outpostStamp[i];
            if (stamp != 0 && stamp == _territories[i].count) list[i - start] = _outposts[i];
        }
    }

    function _end(uint256 start, uint256 size) private pure returns (uint256 end) {
        if (start >= TERRITORY_COUNT) revert BadTerritory();
        end = size > TERRITORY_COUNT - start ? TERRITORY_COUNT : start + size;
    }
}
