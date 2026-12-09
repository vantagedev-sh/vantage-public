// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IPriceFeed} from "../Interfaces.sol";

/// @notice TESTNET / LOCAL ONLY. A hand-set ETH/USD feed. Refuses to deploy on Robinhood mainnet.
contract TestEthUsdFeed is IPriceFeed {
    uint8 public constant decimals = 8;
    address public immutable owner;
    int256 public answer;
    uint256 public updatedAt;

    constructor(int256 first) {
        require(block.chainid != 4663, "not for mainnet");
        owner = msg.sender;
        answer = first;
        updatedAt = block.timestamp;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }

    /// @notice Setting the price, even unchanged, refreshes its timestamp.
    function setPrice(int256 value) external {
        require(msg.sender == owner, "owner only");
        answer = value;
        updatedAt = block.timestamp;
    }
}
