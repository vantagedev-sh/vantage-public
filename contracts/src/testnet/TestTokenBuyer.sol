// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20, IPriceSource, ITokenBuyer} from "../Interfaces.sol";

/// @title TestTokenBuyer — TESTNET ONLY stand-in for a real market swap.
/// @notice Sells VANTAGE from its own stock at the test price source's rate. No real market, so it
///         does not model price impact, trading fees or front-running.
contract TestTokenBuyer is ITokenBuyer {
    IERC20 public immutable token;
    IPriceSource public immutable priceSource;
    address public immutable owner;

    error TestnetOnly();
    error NotOwner();
    error TooFewTokens();
    error TransferFailed();

    constructor(IERC20 token_, IPriceSource priceSource_) {
        if (block.chainid == 4663) revert TestnetOnly();
        token = token_;
        priceSource = priceSource_;
        owner = msg.sender;
    }

    function amountFor(uint256 weiAmount) public view returns (uint256) {
        (uint256 ethUsd, uint256 tokenUsd,) = priceSource.prices();
        return weiAmount * ethUsd * 1e12 / tokenUsd;
    }

    function buy(uint256 minTokens, address to) external payable returns (uint256 amount) {
        amount = amountFor(msg.value);
        if (amount < minTokens) revert TooFewTokens();
        if (!token.transfer(to, amount)) revert TransferFailed();
    }

    function withdrawEth() external {
        if (msg.sender != owner) revert NotOwner();
        (bool ok,) = owner.call{value: address(this).balance}("");
        if (!ok) revert TransferFailed();
    }
}
