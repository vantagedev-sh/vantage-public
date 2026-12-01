// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20, ITokenBuyer, IRewardPool} from "./Interfaces.sol";

/// @title RewardRouter
/// @notice Holds ETH that belongs to territory owners until it is spent on VANTAGE and added to the
///         next reward drop. Money comes in from three places: the game's takeover reward share,
///         sponsors' payments (their owners' part) and the operator's own deposits.
///         Nothing in here can be withdrawn as ETH by anyone: it can only become holder rewards.
/// @dev    UNAUDITED PROTOTYPE. Before mainnet it needs a real ITokenBuyer.
///         TRUST ASSUMPTION: the operator chooses when to buy and the minimum accepted amount.
contract RewardRouter {
    IRewardPool public immutable game;
    IERC20 public immutable token;
    ITokenBuyer public immutable buyer; // fixed, so the holders' ETH can't be redirected later
    address public immutable admin;

    address public operator;
    uint256 public holderEth; // waiting to be turned into rewards
    uint256 public totalGameEth; // the holders' share of ETH takeovers
    uint256 public totalCommunityEth; // sponsors' owners' share, and anything else added for holders
    uint256 public totalDirectEth; // deposited by the operator and spent at once
    uint256 public totalEthSpent;
    uint256 public totalRewarded;
    uint256 private _lock = 1;

    event GameEthReceived(uint256 amount);
    event CommunityEthReceived(address indexed from, uint256 amount);
    event RewardsBought(uint256 ethSpent, uint256 tokensDeposited);
    event OperatorSet(address operator);

    error NotAllowed();
    error BadConfig();
    error BadAmount();
    error BadSwap();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(IRewardPool game_, ITokenBuyer buyer_, address admin_) {
        if (address(game_) == address(0) || address(buyer_) == address(0) || admin_ == address(0)) revert BadConfig();
        game = game_;
        token = IERC20(game_.token());
        buyer = buyer_;
        admin = admin_;
        operator = admin_;
    }

    /// @notice The game's takeover reward share.
    function addGameEth() external payable {
        if (msg.sender != address(game)) revert NotAllowed();
        holderEth += msg.value;
        totalGameEth += msg.value;
        emit GameEthReceived(msg.value);
    }

    /// @notice Anyone may add ETH for territory owners. The sponsor board pays through here.
    function addCommunityEth() external payable {
        if (msg.value == 0) revert BadAmount();
        holderEth += msg.value;
        totalCommunityEth += msg.value;
        emit CommunityEthReceived(msg.sender, msg.value);
    }

    /// @notice Spends waiting holder ETH on VANTAGE and adds all of it to the next reward drop.
    function buyAndReward(uint256 ethAmount, uint256 minTokens) external nonReentrant {
        if (msg.sender != operator) revert NotAllowed();
        if (ethAmount == 0 || ethAmount > holderEth || minTokens == 0) revert BadAmount();
        holderEth -= ethAmount;
        _swapAndDeposit(ethAmount, minTokens);
    }

    /// @notice Deposits fresh ETH for holders. Exactly the ETH sent is spent: ETH already waiting
    ///         here is left untouched.
    function depositAndReward(uint256 minTokens) external payable nonReentrant {
        if (msg.sender != operator) revert NotAllowed();
        if (msg.value == 0 || minTokens == 0) revert BadAmount();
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

    function setOperator(address to) external {
        if (msg.sender != admin) revert NotAllowed();
        operator = to;
        emit OperatorSet(to);
    }
}
