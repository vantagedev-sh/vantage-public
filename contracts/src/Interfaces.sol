// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IERC20 {
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

interface IPriceSource {
    /// @return ethUsd    USD per 1 ETH, 6 decimals
    /// @return tokenUsd  USD per 1 whole token, 18 decimals
    /// @return updatedAt timestamp of the prices
    function prices() external view returns (uint256 ethUsd, uint256 tokenUsd, uint256 updatedAt);
}
