// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories} from "../src/VantageTerritories.sol";
import {RewardRouter} from "../src/RewardRouter.sol";
import {SponsorBoard} from "../src/SponsorBoard.sol";
import {TestVantage} from "../src/testnet/TestVantage.sol";
import {TestPriceSource} from "../src/testnet/TestPriceSource.sol";
import {TestTokenBuyer} from "../src/testnet/TestTokenBuyer.sol";
import {IERC20, ITokenBuyer, IRewardPool, IHolderFund} from "../src/Interfaces.sol";

interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function envOr(string calldata, uint256) external returns (uint256);
    function envAddress(string calldata) external returns (address);
}

/// @notice TESTNET / LOCAL ONLY: the game, its reward contract and the sponsor board, fully wired.
///         A new test token is minted so the stand-in seller can be stocked without any other wallet.
/// Env: OWNER (required: game owner, treasury and admin). PRESALE_SECONDS (default 2 days),
///      SPONSOR_DAY_WEI (default 0.00005 test ETH), SPONSOR_OWNERS_BPS (default 5000).
contract DeployRewardsTestnet {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    uint256 private constant BUYER_STOCK = 300_000_000e18;

    event Deployed(address game, address token, address priceSource, address router, address sponsorBoard, address buyer);

    function run() external {
        require(block.chainid == 46630 || block.chainid == 31337, "testnet or local only");
        address owner = vm.envAddress("OWNER");
        uint256 presale = vm.envOr("PRESALE_SECONDS", uint256(2 days));
        uint256 dayPrice = vm.envOr("SPONSOR_DAY_WEI", uint256(0.00005 ether));
        uint256 ownersBps = vm.envOr("SPONSOR_OWNERS_BPS", uint256(5000));

        vm.startBroadcast();
        TestVantage token = new TestVantage();
        TestPriceSource price = new TestPriceSource(2000e6, 5e13); // ETH $2,000; tVANTAGE $0.00005
        VantageTerritories game = new VantageTerritories(IERC20(address(token)), price, owner, 0, presale, 30 days);
        TestTokenBuyer buyer = new TestTokenBuyer(IERC20(address(token)), price);
        RewardRouter router = new RewardRouter(IRewardPool(address(game)), ITokenBuyer(address(buyer)), owner);
        SponsorBoard sponsors = new SponsorBoard(IHolderFund(address(router)), owner, dayPrice, ownersBps);
        game.setRewarder(address(router));
        require(token.transfer(address(buyer), BUYER_STOCK), "stock");
        // The rest of the deployer's tokens go to the owner. The faucet keeps its own reserve.
        require(token.transfer(owner, 900_000_000e18 - BUYER_STOCK), "owner tokens");
        game.transferOwnership(owner);
        vm.stopBroadcast();

        emit Deployed(address(game), address(token), address(price), address(router), address(sponsors), address(buyer));
    }
}
