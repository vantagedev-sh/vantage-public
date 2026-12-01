// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories as VT} from "../src/VantageTerritories.sol";
import {RewardRouter} from "../src/RewardRouter.sol";
import {SponsorBoard as Board} from "../src/SponsorBoard.sol";
import {TestVantage} from "../src/testnet/TestVantage.sol";
import {TestPriceSource} from "../src/testnet/TestPriceSource.sol";
import {TestTokenBuyer} from "../src/testnet/TestTokenBuyer.sol";
import {IERC20, IRewardPool, IHolderFund} from "../src/Interfaces.sol";

interface Vm {
    function warp(uint256) external;
    function getBlockTimestamp() external view returns (uint256);
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
}

/// @dev A sponsor that tries to take its refund twice.
contract GreedySponsor {
    Board board;
    uint256 public calls;

    function book(Board b) external payable {
        board = b;
        b.request{value: msg.value}(0, 1, "x", 0, 0, 0);
    }

    function pull() external {
        board.withdraw();
    }

    receive() external payable {
        calls++;
        if (calls < 3) {
            try board.withdraw() {} catch {}
        }
    }
}

contract SponsorBoardTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    VT game;
    TestVantage token;
    RewardRouter router;
    Board board;

    address constant ADMIN = address(0xC0FFEE);
    address constant BRAND = address(0xB4A2D);
    address constant ALICE = address(0xA11CE);
    address constant BOB = address(0xB0B);
    address constant STRANGER = address(0x5757);
    uint256 constant DAY_PRICE = 0.01 ether;

    function setUp() public {
        vm.warp(1_000_000);
        token = new TestVantage();
        TestPriceSource price = new TestPriceSource(2000e6, 5e13);
        game = new VT(IERC20(address(token)), price, address(0xBEEF), 0, 2 days, 365 days);
        TestTokenBuyer buyer = new TestTokenBuyer(IERC20(address(token)), price);
        token.transfer(address(buyer), 500_000_000e18);
        router = new RewardRouter(IRewardPool(address(game)), buyer, ADMIN);
        game.setRewarder(address(router));
        board = new Board(IHolderFund(address(router)), ADMIN, DAY_PRICE, 5000);
        vm.deal(BRAND, 10 ether);
        vm.deal(ALICE, 10 ether);
        vm.deal(BOB, 10 ether);
    }

    function eq(uint256 a, uint256 b) internal pure {
        require(a == b, "not equal");
    }

    function book(uint256 sector, uint256 n) internal returns (uint256 id) {
        vm.prank(BRAND);
        id = board.request{value: DAY_PRICE * n}(sector, n, "Acme", "Hello", 0, 0);
    }

    function approve(uint256 id) internal {
        vm.prank(ADMIN);
        board.approve(id);
    }

    function ad(uint256 id) internal view returns (Board.Ad memory) {
        return board.getAds(id, 1)[0];
    }

    function testPaymentIsHeldUntilApproval() public {
        book(0, 3);
        eq(address(board).balance, 3 * DAY_PRICE);
        eq(router.holderEth(), 0);
        eq(board.credit(ADMIN), 0);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NothingToWithdraw.selector);
        board.withdraw();
    }

    function testApprovalSplitsHalfToOwnersHalfToAdmin() public {
        approve(book(0, 4));
        eq(router.holderEth(), 2 * DAY_PRICE);
        eq(board.credit(ADMIN), 2 * DAY_PRICE);
        eq(board.totalToOwners(), 2 * DAY_PRICE);
        vm.prank(ADMIN);
        board.withdraw();
        eq(ADMIN.balance, 2 * DAY_PRICE);
        eq(address(board).balance, 0);
    }

    function testOwnersGetSponsorMoneyAsVantage() public {
        vm.prank(ALICE);
        game.acquireWithEth{value: 0.0005 ether}(0, 0.0005 ether);
        vm.warp(game.activationTime());
        approve(book(0, 10)); // 0.1 ETH, half to owners
        vm.prank(ADMIN);
        router.buyAndReward(0.05 ether, 1);
        vm.warp(game.nextDrop());
        // 0.05 ETH = $100 = 2,000,000 tVANTAGE, all to the only owner.
        require(game.earned(ALICE) > 1_999_999e18 && game.earned(ALICE) <= 2_000_000e18, "share");
    }

    function testAdsQueuePerSector() public {
        uint256 a = book(1, 2);
        uint256 b = book(1, 3);
        uint256 c = book(2, 1);
        approve(a);
        approve(b);
        approve(c);
        eq(ad(a).end, ad(a).start + 2 days);
        eq(ad(b).start, ad(a).end);
        eq(ad(b).end, ad(b).start + 3 days);
        eq(ad(c).start, vm.getBlockTimestamp());
        vm.warp(ad(b).end + 1 days);
        uint256 d = book(1, 1);
        approve(d);
        eq(ad(d).start, vm.getBlockTimestamp()); // no backdating
    }

    function testRejectAndCancelRefundInFull() public {
        uint256 a = book(0, 2);
        uint256 b = book(0, 1);
        vm.prank(ADMIN);
        board.reject(a);
        vm.prank(BRAND);
        board.cancel(b);
        eq(board.credit(BRAND), 3 * DAY_PRICE);
        vm.prank(BRAND);
        board.withdraw();
        eq(BRAND.balance, 10 ether);
        eq(router.holderEth(), 0);
    }

    function testClosedRequestsCannotBeReused() public {
        uint256 a = book(0, 1);
        approve(a);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NotPending.selector);
        board.approve(a);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NotPending.selector);
        board.reject(a);
        vm.prank(BRAND);
        vm.expectRevert(Board.NotPending.selector);
        board.cancel(a);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NotPending.selector);
        board.approve(99);
    }

    function testOnlyAdminModeratesAndOnlySponsorCancels() public {
        uint256 a = book(0, 1);
        vm.prank(STRANGER);
        vm.expectRevert(Board.NotAllowed.selector);
        board.approve(a);
        vm.prank(STRANGER);
        vm.expectRevert(Board.NotAllowed.selector);
        board.reject(a);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NotAllowed.selector);
        board.cancel(a);
        vm.prank(STRANGER);
        vm.expectRevert(Board.NotAllowed.selector);
        board.setTerms(1, 5000);
    }

    function testTakeDownStopsAnAdWithoutMovingMoney() public {
        uint256 a = book(0, 1);
        approve(a);
        vm.prank(ADMIN);
        board.takeDown(a);
        require(ad(a).status == Board.Status.TakenDown, "status");
        eq(board.credit(BRAND), 0);
        eq(router.holderEth(), DAY_PRICE / 2);
        vm.prank(ADMIN);
        vm.expectRevert(Board.NotRunning.selector);
        board.takeDown(a);
    }

    function testBadRequestsRejected() public {
        vm.prank(BRAND);
        vm.expectRevert(Board.BadRequest.selector);
        board.request{value: DAY_PRICE}(4, 1, "a", 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.BadRequest.selector);
        board.request{value: 0}(0, 0, "a", 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.BadRequest.selector);
        board.request{value: DAY_PRICE * 31}(0, 31, "a", 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.BadRequest.selector);
        board.request{value: DAY_PRICE}(0, 1, bytes32(0), 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.BadRequest.selector);
        board.request{value: DAY_PRICE}(0, 1, bytes32("abcdefghijklmnopqrstuvwxy"), 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.WrongPayment.selector);
        board.request{value: DAY_PRICE}(0, 2, "a", 0, 0, 0);
        vm.prank(BRAND);
        vm.expectRevert(Board.WrongPayment.selector);
        board.request{value: DAY_PRICE + 1}(0, 1, "a", 0, 0, 0);
    }

    function testOwnersShareHasAFloorAndIsLockedPerRequest() public {
        uint256 a = book(0, 2);
        vm.prank(ADMIN);
        vm.expectRevert(Board.BadConfig.selector);
        board.setTerms(DAY_PRICE, 2999);
        vm.prank(ADMIN);
        board.setTerms(DAY_PRICE, 3000);
        approve(a); // keeps the 50% it was requested under
        eq(router.holderEth(), DAY_PRICE);
        approve(book(0, 10));
        eq(router.holderEth(), DAY_PRICE + 3 * DAY_PRICE);
    }

    function testRefundCannotBeTakenTwice() public {
        GreedySponsor g = new GreedySponsor();
        vm.deal(address(this), 1 ether);
        g.book{value: DAY_PRICE}(board);
        book(0, 5); // someone else's money sits in the contract too
        vm.prank(ADMIN);
        board.reject(0);
        g.pull();
        eq(address(g).balance, DAY_PRICE);
        eq(address(board).balance, 5 * DAY_PRICE);
    }

    function testFuzzSplitNeverLosesOrCreatesMoney(uint8 n, uint16 bps) public {
        uint256 d = uint256(n) % 30 + 1;
        uint256 share = uint256(bps) % 7001 + 3000;
        vm.prank(ADMIN);
        board.setTerms(DAY_PRICE + 1, share);
        vm.prank(BRAND);
        uint256 id = board.request{value: (DAY_PRICE + 1) * d}(3, d, "a", 0, 0, 0);
        approve(id);
        eq(router.holderEth() + board.credit(ADMIN), (DAY_PRICE + 1) * d);
        eq(address(board).balance, board.credit(ADMIN));
    }
}
