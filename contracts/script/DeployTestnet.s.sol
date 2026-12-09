// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";
import {TestEthUsdFeed} from "../src/testnet/TestEthUsdFeed.sol";
import {IPriceFeed} from "../src/Interfaces.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envOr(string calldata, uint256) external returns (uint256);
    function envOr(string calldata, address) external returns (address);
}

/// @notice TESTNET / LOCAL ONLY. Deploys the game with a hand-set ETH/USD test feed. The presale does
///         NOT start until the owner presses Start presale on the Admin page (or calls startPresale()).
/// Env: OWNER (who gets the owner controls, default: the deployer; also the default treasury),
///      TREASURY (can't be changed later), ETH_USD (whole dollars, default 2000),
///      PRESALE_SECONDS (default 2 days), MAX_PRICE_AGE (default 30 days; the test feed is hand-set).
contract DeployTestnet {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    event Deployed(address game, address feed, uint256 deployBlock);

    function run() external returns (VantageTerritories game, TestEthUsdFeed feed) {
        require(block.chainid == 46630 || block.chainid == 31337, "testnet or local only");
        uint256 ethUsd = vm.envOr("ETH_USD", uint256(2000));
        uint256 presale = vm.envOr("PRESALE_SECONDS", uint256(2 days));
        uint256 maxAge = vm.envOr("MAX_PRICE_AGE", uint256(30 days));
        address newOwner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", newOwner);

        vm.startBroadcast();
        feed = new TestEthUsdFeed(int256(ethUsd * 1e8));
        game = new VantageTerritories(treasury, IPriceFeed(address(feed)), maxAge, presale);
        if (newOwner != msg.sender) game.transferOwnership(newOwner);
        vm.stopBroadcast();

        emit Deployed(address(game), address(feed), block.number);
    }
}
