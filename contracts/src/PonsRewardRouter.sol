// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20, IFeeEscrow, ITokenBuyer, IRewardPool} from "./Interfaces.sol";

/// @title PonsRewardRouter
/// @notice Set as the Pons creator-fee recipient. Splits incoming ETH between territory holders and the
///         creator, then spends the holders' part on VANTAGE and deposits it as game rewards.
/// @dev    UNAUDITED PROTOTYPE. Tested only against stand-ins, not against Pons itself. Before mainnet:
///         verify the real escrow, write a real ITokenBuyer, and decide how the fee recipient can be
///         moved if this contract must be replaced (it has no function for that yet).
///         TRUST ASSUMPTIONS: the creator can set the holder share anywhere from 0% to 100% at any time,
///         and the operator chooses when to buy and the minimum accepted amount.
contract PonsRewardRouter {
    uint256 private constant BPS = 10_000;

    IFeeEscrow public immutable escrow;
    IRewardPool public immutable game;
    IERC20 public immutable token;
    ITokenBuyer public immutable buyer; // fixed, so the holders' ETH can't be redirected later
    address public immutable creator;

    uint256 public holderBps; // 3000 = 30% to holders; the creator can change it
    address public operator;
    uint256 public holderEth; // waiting to be turned into rewards
    uint256 public creatorEth; // waiting for the creator to withdraw
    uint256 public totalEthReceived; // Pons fees (and any other plain transfers)
    uint256 public totalGameEth; // the holders' share of ETH takeovers
    uint256 public totalDirectEth; // deposited by the operator purely for holders
    uint256 public totalEthSpent;
    uint256 public totalRewarded;
    uint256 private _lock = 1;

    event FeesReceived(uint256 amount, uint256 toHolders, uint256 toCreator);
    event RewardsBought(uint256 ethSpent, uint256 tokensDeposited);
    event CreatorWithdrawal(uint256 amount);
    event GameEthReceived(uint256 amount);
    event OperatorSet(address operator);
    event HolderShareChanged(uint256 oldBps, uint256 newBps);

    error NotAllowed();
    error BadConfig();
    error BadAmount();
    error BadSwap();
    error NothingToWithdraw();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(IFeeEscrow escrow_, IRewardPool game_, ITokenBuyer buyer_, address creator_, uint256 holderBps_) {
        if (
            address(escrow_) == address(0) || address(game_) == address(0) || address(buyer_) == address(0)
                || creator_ == address(0) || holderBps_ == 0 || holderBps_ > BPS
        ) revert BadConfig();
        escrow = escrow_;
        game = game_;
        token = IERC20(game_.token());
        buyer = buyer_;
        creator = creator_;
        operator = creator_;
        holderBps = holderBps_;
    }

    /// @dev Deliberately empty so even a sender that forwards little gas succeeds. `sync` does the split.
    receive() external payable {}

    /// @notice The game's takeover reward share. All of it goes to holders; the fee split doesn't apply.
    /// @dev    Booked immediately, so `sync` never treats it as a Pons fee.
    function addGameEth() external payable {
        if (msg.sender != address(game)) revert NotAllowed();
        holderEth += msg.value;
        totalGameEth += msg.value;
        emit GameEthReceived(msg.value);
    }

    /// @notice Splits any ETH that has arrived since the last split.
    function sync() public {
        _sync(0);
    }

    /// @dev `reserved` is ETH in this call that is already spoken for and must not be split.
    function _sync(uint256 reserved) private {
        uint256 fresh = address(this).balance - reserved - holderEth - creatorEth;
        if (fresh == 0) return;
        uint256 toHolders = fresh * holderBps / BPS;
        holderEth += toHolders;
        creatorEth += fresh - toHolders;
        totalEthReceived += fresh;
        emit FeesReceived(fresh, toHolders, fresh - toHolders);
    }

    /// @notice Anyone may claim the fees waiting in the escrow.
    function collect() external nonReentrant {
        if (escrow.balanceOf(address(this)) != 0) escrow.claim();
        sync();
    }

    /// @notice Spends holders' ETH on VANTAGE and adds all of it to the next reward drop.
    function buyAndReward(uint256 ethAmount, uint256 minTokens) external nonReentrant {
        if (msg.sender != operator) revert NotAllowed();
        sync();
        if (ethAmount == 0 || ethAmount > holderEth || minTokens == 0) revert BadAmount();
        holderEth -= ethAmount;
        _swapAndDeposit(ethAmount, minTokens);
    }

    /// @notice Deposits fresh ETH purely for holders. Exactly the ETH sent is spent: none of it is
    ///         split with the creator, and fees or holder ETH already here are left untouched.
    function depositAndReward(uint256 minTokens) external payable nonReentrant {
        if (msg.sender != operator) revert NotAllowed();
        if (msg.value == 0 || minTokens == 0) revert BadAmount();
        _sync(msg.value);
        totalDirectEth += msg.value;
        _swapAndDeposit(msg.value, minTokens);
    }

    function _swapAndDeposit(uint256 ethAmount, uint256 minTokens) private {
        uint256 ethBefore = address(this).balance;
        uint256 tokensBefore = token.balanceOf(address(this));
        buyer.buy{value: ethAmount}(minTokens, address(this));
        // Measure what really arrived instead of trusting the buyer's word.
        uint256 received = token.balanceOf(address(this)) - tokensBefore;
        if (received < minTokens || address(this).balance != ethBefore - ethAmount) revert BadSwap();
        totalEthSpent += ethAmount;
        totalRewarded += received;
        if (!token.approve(address(game), received)) revert TransferFailed();
        game.depositReward(received);
        emit RewardsBought(ethAmount, received);
    }

    /// @notice Changes the split for fees that arrive from now on. Whatever is already here, or already
    ///         waiting in the escrow, is first split at the old share.
    function setHolderBps(uint256 newBps) external nonReentrant {
        if (msg.sender != creator) revert NotAllowed();
        if (newBps > BPS) revert BadConfig();
        // A failing escrow must not block the change, so the claim is best-effort.
        try escrow.balanceOf(address(this)) returns (uint256 waiting) {
            if (waiting != 0) try escrow.claim() {} catch {}
        } catch {}
        sync();
        emit HolderShareChanged(holderBps, newBps);
        holderBps = newBps;
    }

    function withdrawCreator() external nonReentrant {
        if (msg.sender != creator) revert NotAllowed();
        sync();
        uint256 amount = creatorEth;
        if (amount == 0) revert NothingToWithdraw();
        creatorEth = 0;
        emit CreatorWithdrawal(amount);
        (bool ok,) = creator.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function setOperator(address to) external {
        if (msg.sender != creator) revert NotAllowed();
        operator = to;
        emit OperatorSet(to);
    }
}
