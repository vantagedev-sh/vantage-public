// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";
import {TestVantage} from "../src/testnet/TestVantage.sol";
import {TestPriceSource} from "../src/testnet/TestPriceSource.sol";
import {IERC20} from "../src/Interfaces.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envOr(string calldata, uint256) external returns (uint256);
    function envOr(string calldata, address) external returns (address);
}

/// @notice TESTNET / LOCAL ONLY deployment with a valueless token and typed-in prices.
/// Optional env: PRESALE_SECONDS (default 5 days), TREASURY (default: the deployer).
contract DeployTestnet {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    event Deployed(address game, address token, address priceSource, uint256 deployBlock);

    function run() external returns (VantageTerritories game, TestVantage token, TestPriceSource price) {
        require(block.chainid == 46630 || block.chainid == 31337, "testnet or local only");
        uint256 presale = vm.envOr("PRESALE_SECONDS", uint256(5 days));
        address treasury = vm.envOr("TREASURY", msg.sender);

        vm.startBroadcast();
        token = new TestVantage();
        price = new TestPriceSource(2000e6, 5e13); // ETH $2,000; tVANTAGE $0.00005
        game = new VantageTerritories(IERC20(address(token)), price, treasury, 0, presale, 30 days);
        vm.stopBroadcast();

        emit Deployed(address(game), address(token), address(price), block.number);
    }
}
