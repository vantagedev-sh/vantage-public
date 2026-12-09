// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @dev Where the sponsor board sends territory owners' share.
interface IHolderFund {
    function addCommunityEth() external payable;
}
