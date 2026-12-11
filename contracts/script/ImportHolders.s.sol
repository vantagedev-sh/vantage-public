// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envAddress(string calldata) external view returns (address);
}

/// @notice Loads the holders of the old mainnet contract (0xf4d1c64768d24ed6002dca33245b92dd226753a0) into a fresh VantageTerritories,
///         then closes the import for good. Generated from holders-snapshot.json at block 135567330.
///         Run it once, before the presale starts, as the contract's owner:
///           GAME=<new contract> forge script script/ImportHolders.s.sol --rpc-url <rpc> --account <keystore> --broadcast
contract ImportHolders {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    uint256 private constant COUNT = 14;

    function run() external {
        VantageTerritories game = VantageTerritories(vm.envAddress("GAME"));
        uint256[] memory ids = new uint256[](COUNT);
        address[] memory owners = new address[](COUNT);
        uint256[] memory prices = new uint256[](COUNT);
        ids[0] = 0; owners[0] = 0x75E5CB06239b552187A705308c58966e7D4B9FE1; prices[0] = 5760000;
        ids[1] = 1; owners[1] = 0x75E5CB06239b552187A705308c58966e7D4B9FE1; prices[1] = 5760000;
        ids[2] = 6; owners[2] = 0x466DD58403357E30328c7096AD9E1b6FE7357464; prices[2] = 4800000;
        ids[3] = 7; owners[3] = 0x466DD58403357E30328c7096AD9E1b6FE7357464; prices[3] = 4800000;
        ids[4] = 27; owners[4] = 0xE2f9ef31A2810e25d1382aE0704FDC615018965b; prices[4] = 8000000;
        ids[5] = 28; owners[5] = 0xE2f9ef31A2810e25d1382aE0704FDC615018965b; prices[5] = 8000000;
        ids[6] = 29; owners[6] = 0x5d0af056DdC172756928b05b5B850Efa222686D4; prices[6] = 6000000;
        ids[7] = 35; owners[7] = 0xE2f9ef31A2810e25d1382aE0704FDC615018965b; prices[7] = 8000000;
        ids[8] = 36; owners[8] = 0xE2f9ef31A2810e25d1382aE0704FDC615018965b; prices[8] = 8294400;
        ids[9] = 37; owners[9] = 0x5d0af056DdC172756928b05b5B850Efa222686D4; prices[9] = 6000000;
        ids[10] = 62; owners[10] = 0x8Def659FEa1E7d0F527D7ed5bCB57D652a9c40B6; prices[10] = 4800000;
        ids[11] = 63; owners[11] = 0x8Def659FEa1E7d0F527D7ed5bCB57D652a9c40B6; prices[11] = 4800000;
        ids[12] = 128; owners[12] = 0x1624DB7b0dA3934c2A3B4eb8Ea7Bc59253AC5ebD; prices[12] = 4800000;
        ids[13] = 129; owners[13] = 0x1624DB7b0dA3934c2A3B4eb8Ea7Bc59253AC5ebD; prices[13] = 4800000;
        vm.startBroadcast();
        game.importTerritories(ids, owners, prices);
        game.finishImport();
        vm.stopBroadcast();
    }
}
