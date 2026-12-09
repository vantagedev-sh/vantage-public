// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {KeeperPriceFeed as Feed} from "../src/KeeperPriceFeed.sol";

interface Vm {
    function warp(uint256) external;
    function prank(address) external;
    function expectRevert(bytes4) external;
}

contract KeeperPriceFeedTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant KEEPER = address(0xBEE);
    address constant STRANGER = address(0x5757);
    Feed feed;

    function setUp() public {
        vm.warp(1_000_000);
        feed = new Feed(KEEPER, 3000e8);
    }

    function answer() internal view returns (int256 a) {
        (, a,,,) = feed.latestRoundData();
    }

    function testKeeperMovesPriceWithinBounds() public {
        vm.warp(1_000_100);
        vm.prank(KEEPER);
        feed.update(3100e8); // +3.3%
        require(answer() == 3100e8, "updated");
        (, , , uint256 at,) = feed.latestRoundData();
        require(at == 1_000_100, "timestamp");
    }

    function testKeeperCannotJumpOrSpam() public {
        vm.warp(1_000_100);
        vm.prank(KEEPER);
        vm.expectRevert(Feed.StepTooBig.selector);
        feed.update(4000e8);
        vm.prank(KEEPER);
        feed.update(3050e8);
        vm.prank(KEEPER);
        vm.expectRevert(Feed.TooFast.selector);
        feed.update(3060e8);
    }

    function testOnlyKeeperOrOwnerAndNoBadPrices() public {
        vm.prank(STRANGER);
        vm.expectRevert(Feed.NotAllowed.selector);
        feed.update(3000e8);
        vm.warp(1_000_100);
        vm.prank(KEEPER);
        vm.expectRevert(Feed.BadPrice.selector);
        feed.update(0);
        feed.update(6000e8); // the owner (this contract) can reset the price at any size
        require(answer() == 6000e8, "owner set");
    }

    function testOwnerChangesKeeper() public {
        feed.setKeeper(STRANGER);
        vm.warp(1_000_100);
        vm.prank(KEEPER);
        vm.expectRevert(Feed.NotAllowed.selector);
        feed.update(3010e8);
        vm.prank(STRANGER);
        feed.update(3010e8);
        vm.prank(STRANGER);
        vm.expectRevert(Feed.NotAllowed.selector);
        feed.setKeeper(KEEPER);
    }
}
