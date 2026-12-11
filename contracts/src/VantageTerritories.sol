// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IPriceFeed} from "./Interfaces.sol";

/// @title VantageTerritories
/// @notice 256 hex territories (4 sectors of 8x8) bought with ETH. Takeover fees are shared with
///         holders, in ETH, by weight and time held.
/// @dev    UNAUDITED. Prices are fixed in US dollars and converted to ETH at purchase time using a
///         Chainlink-style ETH/USD feed. USD values use 6 decimals.
contract VantageTerritories {
    // ───────────────────────── Constants ─────────────────────────
    uint256 public constant TERRITORY_COUNT = 256;
    uint256 public constant SECTOR_SIZE = 64;
    uint256 private constant ROW = 8;

    // Claim price in dollars by tier: Standard $2, Prime $3, Core $4 in the presale, doubled after.
    uint256 public constant AFTER_PRESALE_MULTIPLIER = 2;
    uint256 private constant USD = 1e6;
    uint256 public constant PRESALE_WALLET_LIMIT = 5;
    uint256 public constant PRICE_STEP_BPS = 2000; // +20% per acquisition
    uint256 public constant FEE_BPS = 500; // 5% of a takeover
    uint256 public constant REWARD_SHARE_BPS = 8000; // 80% of that fee
    uint256 public constant DROP_PERIOD = 1 days;
    uint256 public constant DROP_OFFSET = 2 hours; // rewards drop at 02:00 UTC
    // Reward weight by position. Per sector: 4 Core tiles, 12 Prime tiles around them, 48 Standard.
    uint256 public constant STANDARD_WEIGHT = 100;
    uint256 public constant PRIME_WEIGHT = 200;
    uint256 public constant CORE_WEIGHT = 300;
    uint256 public constant NEIGHBOR_WEIGHT = 10;
    uint256 public constant MAX_BOOST_BPS = 1000; // a booster can add at most +10% of a tile's own weight
    uint256 private constant PRECISION = 1e18;
    uint256 private constant BPS = 10_000;

    // ───────────────────────── Types ─────────────────────────
    struct Territory {
        address owner;
        uint96 priceUsd; // takeover price once owned (6 decimals); unused while unowned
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
        uint256 startTime; // 0 until the owner starts the presale
        uint256 activationTime; // when takeovers open
        uint256 ethUsd; // USD per ETH from the feed, 6 decimals (0 if the feed can't be read)
        uint256 priceUpdatedAt;
        uint256 maxPriceAge;
        uint256 totalWeight;
        uint256 rewardPot; // ETH waiting for the next drop
        uint256 nextDrop; // when the pot is due
        uint256 paused;
        uint256 periodStart; // holding time counts from here to nextDrop
        uint256 dropWeightTime; // everyone's weight x seconds at nextDrop, if nothing changes
        uint256 saleEnd; // end of the running sale, or 0 / a past time when there is none
    }

    struct Account {
        uint256 weight;
        uint256 earned;
        uint256 ethCredit;
        uint256 presaleClaims;
        uint256 dropWeightTime; // this wallet's weight x seconds at nextDrop, if nothing changes
    }

    /// @dev The record of one closed reward period.
    struct Drop {
        uint256 end;
        uint256 rate; // wei per weight-second, scaled by PRECISION; 0 if nothing was paid
        uint256 cumulative; // running total of what one weight earned by holding whole periods
    }

    // ───────────────────────── Storage ─────────────────────────
    address public immutable treasury;
    IPriceFeed public immutable feed;
    uint256 public immutable maxPriceAge;
    uint256 public immutable presaleDuration;

    uint256 public startTime; // 0 until startPresale()
    uint256 public activationTime;

    address public owner;
    bool public paused;
    address public booster; // optional contract that may boost tiles (the planned gacha). Set once.
    uint256 public saleEnd; // unclaimed tiles sell at the presale price until this time
    bool public importClosed; // the one-time holder import is over (see importTerritories)

    mapping(uint256 => Territory) private _territories;
    mapping(uint256 => Outpost) private _outposts;
    mapping(uint256 => uint256) private _outpostStamp; // territory.count when saved
    mapping(uint256 => uint256) public boostBps; // extra weight on a tile, lost when it is taken over

    mapping(address => uint256) public presaleClaims;
    mapping(address => uint256) public ethCredit;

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
        uint256 priceUsd,
        uint256 paid,
        uint256 fee,
        uint256 nextPriceUsd
    );
    event OutpostSaved(uint256 indexed territoryId, address indexed owner);
    event RewardAdded(address indexed from, uint256 amount, uint256 dropTime);
    event RewardDropped(uint256 indexed dropTime, uint256 amount, uint256 totalWeightTime);
    event RewardClaimed(address indexed account, uint256 amount);
    event Withdrawal(address indexed account, uint256 amount);
    event PresaleStarted(uint256 startTime, uint256 activationTime);
    event BoostSet(uint256 indexed territoryId, uint256 bps);
    event PausedSet(bool paused);
    event BoosterSet(address indexed booster);
    event SaleStarted(uint256 endsAt);
    event SaleEnded();
    event TerritoryImported(uint256 indexed territoryId, address indexed owner, uint256 nextPriceUsd);
    event ImportFinished();
    event OwnershipTransferred(address indexed from, address indexed to);

    // ───────────────────────── Errors ─────────────────────────
    error NotOwner();
    error Paused();
    error NotStarted();
    error AlreadyStarted();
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
    error NotBooster();
    error BoosterAlreadySet();
    error BadBoost();
    error BadSale();
    error NoSale();
    error ImportIsClosed();
    error BadImport();
    error AlreadyImported();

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

    constructor(address treasury_, IPriceFeed feed_, uint256 maxPriceAge_, uint256 presaleDuration_) {
        if (treasury_ == address(0) || address(feed_) == address(0) || maxPriceAge_ == 0 || presaleDuration_ == 0) {
            revert BadConfig();
        }
        treasury = treasury_;
        feed = feed_;
        maxPriceAge = maxPriceAge_;
        presaleDuration = presaleDuration_;
        owner = msg.sender;
    }

    /// @notice Opens the presale now. The owner presses this once; takeovers open `presaleDuration`
    ///         later, and the first drop is the first 02:00 UTC after that.
    function startPresale() external onlyOwner {
        if (startTime != 0) revert AlreadyStarted();
        _closeImport();
        startTime = block.timestamp;
        activationTime = block.timestamp + presaleDuration;
        nextDrop = dropAfter(activationTime);
        _periodStart = activationTime;
        _countedTo = activationTime;
        emit PresaleStarted(startTime, activationTime);
    }

    // ───────────────────────── Pricing ─────────────────────────
    function inPresale() public view returns (bool) {
        return startTime == 0 || block.timestamp < activationTime;
    }

    /// @notice True while the owner's sale is running.
    function saleActive() public view returns (bool) {
        return block.timestamp < saleEnd;
    }

    /// @notice What an unclaimed territory costs in dollars: $2, $3 or $4 by tier during the presale
    ///         or a sale, and double that otherwise.
    function claimPriceUsd(uint256 id) public view returns (uint256) {
        return _tierDollars(id) * USD * (inPresale() || saleActive() ? 1 : AFTER_PRESALE_MULTIPLIER);
    }

    /// @notice The everyday price of an unclaimed territory, with no presale or sale discount.
    function fullClaimPriceUsd(uint256 id) public pure returns (uint256) {
        return _tierDollars(id) * USD * AFTER_PRESALE_MULTIPLIER;
    }

    function _tierDollars(uint256 id) private pure returns (uint256) {
        return baseWeightOf(id) / STANDARD_WEIGHT + 1; // weights 100, 200, 300 -> $2, $3, $4
    }

    /// @notice What the next buyer pays, in dollars.
    function priceUsdOf(uint256 id) public view returns (uint256) {
        if (id >= TERRITORY_COUNT) revert BadTerritory();
        Territory storage t = _territories[id];
        return t.owner == address(0) ? claimPriceUsd(id) : t.priceUsd;
    }

    /// @dev The feed's answer as USD per ETH with 6 decimals, and when it was updated. Never reverts
    ///      on a stale answer, so the site can still show state.
    function _rawEthUsd() private view returns (uint256 ethUsd, uint256 updatedAt) {
        try feed.latestRoundData() returns (uint80, int256 answer, uint256, uint256 at, uint80) {
            if (answer <= 0) return (0, at);
            uint8 d = feed.decimals();
            ethUsd = d >= 6 ? uint256(answer) / 10 ** (d - 6) : uint256(answer) * 10 ** (6 - d);
            updatedAt = at;
        } catch {}
    }

    function _ethUsd() private view returns (uint256 ethUsd) {
        uint256 at;
        (ethUsd, at) = _rawEthUsd();
        if (ethUsd == 0 || at > block.timestamp || block.timestamp - at > maxPriceAge) revert BadPrice();
    }

    /// @notice Current cost of a territory in dollars and in wei (rounded up).
    function quote(uint256 id) public view returns (uint256 usd, uint256 weiAmount) {
        usd = priceUsdOf(id);
        weiAmount = (usd * 1e18 + _ethUsd() - 1) / _ethUsd();
    }

    // ───────────────────────── Acquisition ─────────────────────────
    function acquire(uint256 id, uint256 maxWei) external payable nonReentrant {
        (uint256 usd, uint256 cost) = quote(id);
        if (cost > maxWei) revert PriceExceedsMax();
        if (msg.value < cost) revert Underpaid();
        if (msg.value > cost) ethCredit[msg.sender] += msg.value - cost;
        _acquire(id, usd, cost);
    }

    function _acquire(uint256 id, uint256 usd, uint256 cost) private {
        if (paused) revert Paused();
        if (startTime == 0 || block.timestamp < startTime) revert NotStarted();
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
        // A tile bought at a presale or sale price is never cheaper to take than a fresh one.
        if (prev == address(0)) {
            uint256 floorUsd = fullClaimPriceUsd(id);
            if (nextUsd < floorUsd) nextUsd = floorUsd;
        }
        t.owner = msg.sender;
        t.priceUsd = uint96(nextUsd);
        t.count += 1;
        t.since = uint40(block.timestamp);

        uint256 fee = _split(prev, cost);
        emit TerritoryAcquired(id, msg.sender, prev, usd, cost, fee, nextUsd);
    }

    /// @dev First claims go to the treasury. Takeovers pay the seller 95%.
    function _split(address prev, uint256 cost) private returns (uint256 fee) {
        if (prev == address(0)) {
            ethCredit[treasury] += cost;
            return 0;
        }
        fee = cost * FEE_BPS / BPS;
        uint256 toRewards = fee * REWARD_SHARE_BPS / BPS;
        ethCredit[prev] += cost - fee;
        ethCredit[treasury] += fee - toRewards;
        _addReward(toRewards);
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

    function _boostWeight(uint256 id) private view returns (uint256) {
        return baseWeightOf(id) * boostBps[id] / BPS;
    }

    function _ownedNeighbors(uint256 id, address who) private view returns (uint256 k) {
        (uint256[6] memory ids, uint256 n) = neighborsOf(id);
        for (uint256 i; i < n; i++) {
            if (_territories[ids[i]].owner == who) k++;
        }
    }

    /// @dev Each adjacent pair adds NEIGHBOR_WEIGHT to both tiles, hence the factor of two.
    ///      A boost belongs to the tile and is lost when it changes hands.
    function _moveWeight(uint256 id, address from, address to) private {
        _updateRewards();
        if (from != address(0)) {
            _settle(from);
            uint256 lost = baseWeightOf(id) + 2 * NEIGHBOR_WEIGHT * _ownedNeighbors(id, from) + _boostWeight(id);
            delete boostBps[id];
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
        if (startTime == 0) return;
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

    /// @notice Anyone may add ETH to the next drop. It can only go to holders.
    function depositReward() public payable {
        if (msg.value == 0) revert NothingToWithdraw();
        _addReward(msg.value);
    }

    /// @notice Same as depositReward. The sponsor board pays the owners' share through here.
    function addCommunityEth() external payable {
        depositReward();
    }

    /// @notice Rewards ready to claim, including a drop that is due but not yet recorded.
    function earned(address a) public view returns (uint256) {
        (uint256 gain, uint256 weightTime, uint256 from) = _carried(a);
        uint256 total = _accrued[a] + gain;
        if (startTime != 0 && block.timestamp >= nextDrop && rewardPot != 0) {
            uint256 all = _closingWeightTime();
            if (all != 0) total += (weightTime + weightOf[a] * (nextDrop - from)) * (rewardPot * PRECISION / all) / PRECISION;
        }
        return total;
    }

    /// @notice A wallet's weight x seconds at the coming drop, if its territories don't change.
    ///         Its share of the pot is this divided by getState().dropWeightTime.
    function dropWeightTimeOf(address a) public view returns (uint256) {
        if (startTime == 0) return 0;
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
        _sendEth(msg.sender, amount);
    }

    // ───────────────────────── Withdrawals ─────────────────────────
    function withdrawEth() external nonReentrant {
        uint256 amount = ethCredit[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        ethCredit[msg.sender] = 0;
        emit Withdrawal(msg.sender, amount);
        _sendEth(msg.sender, amount);
    }

    function _sendEth(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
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

    // ───────────────────────── Boosts (for a later update) ─────────────────────────
    /// @notice Sets a tile's boost, at most MAX_BOOST_BPS of its own weight. Only the booster may call
    ///         it, and the boost disappears when the tile is taken over.
    function setBoost(uint256 id, uint256 bps) external {
        if (msg.sender != booster) revert NotBooster();
        if (bps > MAX_BOOST_BPS) revert BadBoost();
        address holder = _territories[id].owner;
        if (holder == address(0)) revert BadTerritory();
        _updateRewards();
        _settle(holder);
        uint256 before = _boostWeight(id);
        boostBps[id] = bps;
        uint256 afterW = _boostWeight(id);
        if (afterW >= before) {
            weightOf[holder] += afterW - before;
            totalWeight += afterW - before;
        } else {
            weightOf[holder] -= before - afterW;
            totalWeight -= before - afterW;
        }
        emit BoostSet(id, bps);
    }

    // ───────────────────────── Admin ─────────────────────────
    function setPaused(bool value) external onlyOwner {
        paused = value;
        emit PausedSet(value);
    }

    /// @notice Opens a sale: unclaimed tiles cost the presale price until `duration` seconds from now.
    ///         Takeovers are not affected. Calling it again replaces the end time.
    function startSale(uint256 duration) external onlyOwner {
        if (startTime == 0) revert NotStarted();
        if (duration < 1 minutes || duration > 30 days) revert BadSale();
        saleEnd = block.timestamp + duration;
        emit SaleStarted(saleEnd);
    }

    /// @notice Ends the running sale straight away.
    function endSale() external onlyOwner {
        if (!saleActive()) revert NoSale();
        saleEnd = block.timestamp;
        emit SaleEnded();
    }

    /// @notice One-time setup of a new deployment: gives territories to the wallets that held them
    ///         on an earlier contract. It works only before the presale starts, and stops for good
    ///         when finishImport() is called or the presale starts. Each tile's next price must be at
    ///         least the everyday claim price.
    function importTerritories(uint256[] calldata ids, address[] calldata owners, uint256[] calldata nextPricesUsd)
        external
        onlyOwner
    {
        if (importClosed) revert ImportIsClosed();
        if (ids.length != owners.length || ids.length != nextPricesUsd.length) revert BadImport();
        for (uint256 i; i < ids.length; i++) {
            uint256 id = ids[i];
            address to = owners[i];
            uint256 price = nextPricesUsd[i];
            if (id >= TERRITORY_COUNT || to == address(0) || price > type(uint96).max) revert BadImport();
            if (price < fullClaimPriceUsd(id)) revert BadImport();
            Territory storage t = _territories[id];
            if (t.owner != address(0)) revert AlreadyImported();
            // Nothing has started counting rewards yet, so weight is simply added.
            uint256 gained = baseWeightOf(id) + 2 * NEIGHBOR_WEIGHT * _ownedNeighbors(id, to);
            weightOf[to] += gained;
            totalWeight += gained;
            t.owner = to;
            t.priceUsd = uint96(price);
            t.count = 1;
            t.since = uint40(block.timestamp);
            emit TerritoryImported(id, to, price);
        }
    }

    /// @notice Permanently closes the import.
    function finishImport() external onlyOwner {
        if (importClosed) revert ImportIsClosed();
        _closeImport();
    }

    function _closeImport() private {
        if (importClosed) return;
        importClosed = true;
        emit ImportFinished();
    }

    /// @notice Permanent. Names the one contract allowed to boost tiles.
    function setBooster(address to) external onlyOwner {
        if (booster != address(0)) revert BoosterAlreadySet();
        if (to.code.length == 0) revert BadConfig();
        booster = to;
        emit BoosterSet(to);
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
        (s.ethUsd, s.priceUpdatedAt) = _rawEthUsd();
        s.maxPriceAge = maxPriceAge;
        s.totalWeight = totalWeight;
        s.paused = paused ? 1 : 0;
        s.saleEnd = saleEnd;
        if (startTime == 0) {
            s.rewardPot = rewardPot;
        } else if (block.timestamp < nextDrop) {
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
        return Account(weightOf[a], earned(a), ethCredit[a], presaleClaims[a], dropWeightTimeOf(a));
    }

    function getTerritories(uint256 start, uint256 size) external view returns (Territory[] memory list) {
        uint256 end = _end(start, size);
        list = new Territory[](end - start);
        for (uint256 i = start; i < end; i++) {
            Territory memory t = _territories[i];
            if (t.owner == address(0)) t.priceUsd = uint96(claimPriceUsd(i));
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
