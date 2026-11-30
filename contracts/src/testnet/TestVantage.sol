// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title TestVantage — TESTNET ONLY. A valueless stand-in for $VANTAGE with a faucet.
contract TestVantage {
    string public constant name = "Test VANTAGE";
    string public constant symbol = "tVANTAGE";
    uint8 public constant decimals = 18;

    uint256 public constant totalSupply = 1_000_000_000e18;
    uint256 public constant FAUCET_AMOUNT = 100_000e18;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(address => uint256) public lastFaucet;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    error FaucetCooldown();

    constructor() {
        uint256 reserve = totalSupply / 10;
        balanceOf[msg.sender] = totalSupply - reserve;
        balanceOf[address(this)] = reserve;
        emit Transfer(address(0), msg.sender, totalSupply - reserve);
        emit Transfer(address(0), address(this), reserve);
    }

    function faucet() external {
        if (lastFaucet[msg.sender] != 0 && block.timestamp - lastFaucet[msg.sender] < 1 days) revert FaucetCooldown();
        lastFaucet[msg.sender] = block.timestamp;
        _move(address(this), msg.sender, FAUCET_AMOUNT);
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _move(msg.sender, to, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) allowance[from][msg.sender] = allowed - value;
        _move(from, to, value);
        return true;
    }

    function _move(address from, address to, uint256 value) private {
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
