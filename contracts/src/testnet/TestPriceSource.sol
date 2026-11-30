// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IPriceSource} from "../Interfaces.sol";

/// @title TestPriceSource — TESTNET ONLY. The owner types in any price. NEVER use with real money.
contract TestPriceSource is IPriceSource {
    address public immutable owner;
    uint256 private _ethUsd;
    uint256 private _tokenUsd;
    uint256 private _updatedAt;

    error NotOwner();
    error TestnetOnly();

    constructor(uint256 ethUsd_, uint256 tokenUsd_) {
        // Refuse to deploy on Robinhood Chain mainnet.
        if (block.chainid == 4663) revert TestnetOnly();
        owner = msg.sender;
        _set(ethUsd_, tokenUsd_);
    }

    function setPrices(uint256 ethUsd_, uint256 tokenUsd_) external {
        if (msg.sender != owner) revert NotOwner();
        _set(ethUsd_, tokenUsd_);
    }

    function prices() external view returns (uint256, uint256, uint256) {
        return (_ethUsd, _tokenUsd, _updatedAt);
    }

    function _set(uint256 ethUsd_, uint256 tokenUsd_) private {
        _ethUsd = ethUsd_;
        _tokenUsd = tokenUsd_;
        _updatedAt = block.timestamp;
    }
}
