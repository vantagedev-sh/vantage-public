// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title TestFeeEscrow — TESTNET ONLY stand-in for the Pons fee escrow.
/// @notice Anyone can "pay trading fees" to a recipient with ETH; the recipient claims them.
contract TestFeeEscrow {
    mapping(address => uint256) public balanceOf;

    error TestnetOnly();
    error NothingToClaim();
    error TransferFailed();

    constructor() {
        if (block.chainid == 4663) revert TestnetOnly();
    }

    function credit(address recipient) external payable {
        balanceOf[recipient] += msg.value;
    }

    function claim() external {
        uint256 amount = balanceOf[msg.sender];
        if (amount == 0) revert NothingToClaim();
        balanceOf[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
