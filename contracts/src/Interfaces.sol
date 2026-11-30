// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IERC20 {
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

interface IPriceSource {
    /// @return ethUsd    USD per 1 ETH, 6 decimals
    /// @return tokenUsd  USD per 1 whole token, 18 decimals
    /// @return updatedAt timestamp of the prices
    function prices() external view returns (uint256 ethUsd, uint256 tokenUsd, uint256 updatedAt);
}

/// @dev The Pons fee escrow, as described in Pons's docs. Verify against the live contract before mainnet.
interface IFeeEscrow {
    function balanceOf(address recipient) external view returns (uint256);
    function claim() external;
}

/// @dev Swaps the ETH sent for VANTAGE and delivers it to `to`.
interface ITokenBuyer {
    function buy(uint256 minTokens, address to) external payable returns (uint256);
}

interface IRewardPool {
    function token() external view returns (address);
    function depositReward(uint256 amount) external;
}

/// @dev The game's view of the reward contract.
interface IHolderSink {
    function addGameEth() external payable;
    function game() external view returns (address);
}
