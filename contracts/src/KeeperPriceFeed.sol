// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IPriceFeed} from "./Interfaces.sol";

/// @title KeeperPriceFeed
/// @notice A small ETH/USD feed with the same read interface as Chainlink, for use only if no
///         Chainlink ETH/USD feed exists on the chain. A bot (the keeper) pushes the price.
/// @dev    UNAUDITED. TRUST ASSUMPTION: the keeper and the owner are trusted to report the real price.
///         The keeper can move the price at most MAX_STEP_BPS per update and no faster than every
///         MIN_INTERVAL. The owner can set any price (for first setup or recovery) and change the keeper.
contract KeeperPriceFeed is IPriceFeed {
    uint8 public constant decimals = 8;
    uint256 public constant MAX_STEP_BPS = 500; // 5% per keeper update
    uint256 public constant MIN_INTERVAL = 60; // seconds between keeper updates

    address public owner;
    address public keeper;
    int256 private _answer;
    uint256 private _updatedAt;
    uint80 private _round;

    event PriceSet(int256 answer, address indexed by);
    event KeeperSet(address indexed keeper);
    event OwnershipTransferred(address indexed from, address indexed to);

    error NotAllowed();
    error BadPrice();
    error TooFast();
    error StepTooBig();

    constructor(address keeper_, int256 firstAnswer) {
        if (firstAnswer <= 0) revert BadPrice();
        owner = msg.sender;
        keeper = keeper_;
        _write(firstAnswer);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (_round, _answer, _updatedAt, _updatedAt, _round);
    }

    /// @notice Keeper update, limited in size and frequency.
    function update(int256 answer) external {
        if (msg.sender != keeper && msg.sender != owner) revert NotAllowed();
        if (answer <= 0) revert BadPrice();
        if (msg.sender == keeper) {
            if (block.timestamp < _updatedAt + MIN_INTERVAL) revert TooFast();
            uint256 old = uint256(_answer);
            uint256 diff = uint256(answer) > old ? uint256(answer) - old : old - uint256(answer);
            if (diff * 10_000 > old * MAX_STEP_BPS) revert StepTooBig();
        }
        _write(answer);
    }

    function setKeeper(address to) external {
        if (msg.sender != owner) revert NotAllowed();
        keeper = to;
        emit KeeperSet(to);
    }

    function transferOwnership(address to) external {
        if (msg.sender != owner || to == address(0)) revert NotAllowed();
        emit OwnershipTransferred(owner, to);
        owner = to;
    }

    function _write(int256 answer) private {
        _answer = answer;
        _updatedAt = block.timestamp;
        _round += 1;
        emit PriceSet(answer, msg.sender);
    }
}
