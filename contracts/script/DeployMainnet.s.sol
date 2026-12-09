// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";
import {KeeperPriceFeed} from "../src/KeeperPriceFeed.sol";
import {IPriceFeed} from "../src/Interfaces.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envUint(string calldata) external returns (uint256);
    function envAddress(string calldata) external returns (address);
    function envOr(string calldata, uint256) external returns (uint256);
    function envOr(string calldata, address) external returns (address);
}

/// @notice MAINNET deployment (Robinhood Chain, chain 4663). The contracts are UNAUDITED.
/// Env (all required unless noted):
///   OWNER      wallet that gets the owner controls
///   TREASURY   wallet that receives first claims and the treasury share. It can NEVER be changed.
///   FEED       the Chainlink ETH/USD feed address on this chain. Leave unset to deploy a KeeperPriceFeed
///              instead (then set KEEPER and ETH_USD, whole dollars, for its first price).
///   MAX_PRICE_AGE  seconds before the feed counts as stale (default 1 day, so check the feed's heartbeat)
///   PRESALE_SECONDS (default 2 days)
/// The presale does not start until the owner presses Start presale.
contract DeployMainnet {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    event Deployed(address game, address feed, uint256 deployBlock);

    function run() external returns (VantageTerritories game, address feedAddress) {
        require(block.chainid == 4663, "mainnet only");
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        feedAddress = vm.envOr("FEED", address(0));
        uint256 maxAge = vm.envOr("MAX_PRICE_AGE", uint256(1 days));
        uint256 presale = vm.envOr("PRESALE_SECONDS", uint256(2 days));

        vm.startBroadcast();
        if (feedAddress == address(0)) {
            KeeperPriceFeed k = new KeeperPriceFeed(vm.envAddress("KEEPER"), int256(vm.envUint("ETH_USD") * 1e8));
            if (owner != msg.sender) k.transferOwnership(owner);
            feedAddress = address(k);
        }
        game = new VantageTerritories(treasury, IPriceFeed(feedAddress), maxAge, presale);
        if (owner != msg.sender) game.transferOwnership(owner);
        vm.stopBroadcast();

        emit Deployed(address(game), feedAddress, block.number);
    }
}
