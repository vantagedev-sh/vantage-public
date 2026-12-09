// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @dev The part of Chainlink's AggregatorV3Interface the game reads.
interface IPriceFeed {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// @dev Where the sponsor board sends territory owners' share.
interface IHolderFund {
    function addCommunityEth() external payable;
}
