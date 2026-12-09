// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envOr(string calldata, uint256) external returns (uint256);
    function envOr(string calldata, address) external returns (address);
}

/// @notice Deploys the ETH game. The presale does NOT start until the owner presses Start presale
///         on the Admin page (or calls startPresale()).
/// Env: OWNER (who gets the owner controls, default: the deployer; also the default treasury),
///      UNIT_WEI (wei per $1; default 0.0005 ether, which is $2,000 per ETH),
///      PRESALE_SECONDS (default 2 days), TREASURY (default: the deployer; it can't be changed later).
contract DeployTestnet {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    event Deployed(address game, uint256 deployBlock);

    function run() external returns (VantageTerritories game) {
        uint256 unitWei = vm.envOr("UNIT_WEI", uint256(0.0005 ether));
        uint256 presale = vm.envOr("PRESALE_SECONDS", uint256(2 days));
        address newOwner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", newOwner);

        vm.startBroadcast();
        game = new VantageTerritories(treasury, unitWei, presale);
        if (newOwner != msg.sender) game.transferOwnership(newOwner);
        vm.stopBroadcast();

        emit Deployed(address(game), block.number);
    }
}
