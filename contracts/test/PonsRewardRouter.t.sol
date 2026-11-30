// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories as VT} from "../src/VantageTerritories.sol";
import {PonsRewardRouter as Router} from "../src/PonsRewardRouter.sol";
import {TestVantage} from "../src/testnet/TestVantage.sol";
import {TestPriceSource} from "../src/testnet/TestPriceSource.sol";
import {TestFeeEscrow} from "../src/testnet/TestFeeEscrow.sol";
import {TestTokenBuyer} from "../src/testnet/TestTokenBuyer.sol";
import {IERC20, IFeeEscrow, ITokenBuyer, IRewardPool} from "../src/Interfaces.sol";

interface Vm {
    function warp(uint256) external;
    function getBlockTimestamp() external view returns (uint256);
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
    function expectRevert() external;
}

/// @dev A dishonest buyer: keeps the ETH and delivers nothing, claiming success.
contract ThiefBuyer is ITokenBuyer {
    function buy(uint256 min, address) external payable returns (uint256) {
        return min;
    }
}

/// @dev Tries to re-enter the router while being paid for a swap.
contract ReenteringBuyer is ITokenBuyer {
    function buy(uint256, address to) external payable returns (uint256) {
        Router(payable(to)).collect();
        return 0;
    }
}

contract BrokenEscrow is IFeeEscrow {
    function balanceOf(address) external pure returns (uint256) {
        return 1;
    }

    function claim() external pure {
        revert("down");
    }
}

contract BrokenSink {
    address public immutable game;

    constructor(address g) {
        game = g;
    }

    function addGameEth() external payable {
        revert("down");
    }
}

contract PonsRewardRouterTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    VT game;
    TestVantage token;
    TestPriceSource price;
    TestFeeEscrow escrow;
    TestTokenBuyer buyer;
    Router router;

    address constant CREATOR = address(0xC0FFEE);
    address constant ALICE = address(0xA11CE);
    address constant BOB = address(0xB0B);
    address constant STRANGER = address(0x5757);

    function setUp() public {
        vm.warp(1_000_000);
        token = new TestVantage();
        price = new TestPriceSource(2000e6, 5e13);
        game = new VT(IERC20(address(token)), price, address(0xBEEF), 0, 5 days, 365 days);
        escrow = new TestFeeEscrow();
        buyer = new TestTokenBuyer(IERC20(address(token)), price);
        token.transfer(address(buyer), 500_000_000e18);
        router = newRouter(buyer);
        game.setRewarder(address(router));
        vm.deal(address(this), 100 ether);
        vm.deal(ALICE, 10 ether);
        vm.deal(BOB, 10 ether);
    }

    // ───────── helpers ─────────
    function newRouter(ITokenBuyer b) internal returns (Router) {
        return new Router(IFeeEscrow(address(escrow)), IRewardPool(address(game)), b, CREATOR, 3000);
    }

    function eq(uint256 a, uint256 b) internal pure {
        require(a == b, "not equal");
    }

    function near(uint256 a, uint256 b, uint256 tol) internal pure {
        require(a + tol >= b && b + tol >= a, "not near");
    }

    function payFees(Router r, uint256 amount) internal {
        escrow.credit{value: amount}(address(r));
        r.collect();
    }

    function buyTile(address who, uint256 id) internal {
        (, uint256 cost,) = game.quote(id);
        vm.prank(who);
        game.acquireWithEth{value: cost}(id, cost);
    }

    // ───────── split ─────────
    function testSplitIsThirtySeventy() public {
        payFees(router, 1 ether);
        eq(router.holderEth(), 0.3 ether);
        eq(router.creatorEth(), 0.7 ether);
        eq(router.totalEthReceived(), 1 ether);
    }

    function testRepeatedSyncDoesNotSplitTwice() public {
        payFees(router, 1 ether);
        router.sync();
        router.sync();
        router.collect(); // nothing waiting in the escrow
        eq(router.holderEth(), 0.3 ether);
        eq(router.creatorEth(), 0.7 ether);
    }

    function testPlainTransferIsSplitEvenWithLittleGas() public {
        payable(address(router)).transfer(1 ether); // forwards only 2300 gas
        router.sync();
        eq(router.holderEth(), 0.3 ether);
    }

    function testRoundingFavoursNobodyBeyondOneWei() public {
        for (uint256 i; i < 7; i++) payFees(router, 3);
        eq(router.holderEth() + router.creatorEth(), 21);
        eq(address(router).balance, 21);
    }

    function testFuzzBooksAlwaysMatchBalance(uint96 a, uint96 b) public {
        vm.deal(address(this), uint256(a) + uint256(b));
        if (a != 0) payFees(router, a);
        uint256 spend = router.holderEth();
        if (spend > 1e6 && spend < 1 ether) {
            vm.prank(CREATOR);
            router.buyAndReward(spend, 1);
        }
        if (b != 0) payFees(router, b);
        eq(address(router).balance, router.holderEth() + router.creatorEth());
        eq(router.totalEthReceived(), uint256(a) + uint256(b));
    }

    // ───────── rewards in VANTAGE ─────────
    function testBuyDepositsAllTokensAsRewards() public {
        payFees(router, 1 ether);
        uint256 expected = buyer.amountFor(0.3 ether); // 0.3 ETH = $600 = 12,000,000 VANTAGE
        eq(expected, 12_000_000e18);
        vm.prank(CREATOR);
        router.buyAndReward(0.3 ether, expected);
        eq(token.balanceOf(address(game)), expected);
        eq(token.balanceOf(address(router)), 0);
        eq(router.holderEth(), 0);
        eq(router.totalRewarded(), expected);
        eq(router.creatorEth(), 0.7 ether);
    }

    function testHoldersEarnVantageByWeight() public {
        buyTile(ALICE, 0);
        buyTile(ALICE, 1); // neighbors: weight 220
        buyTile(BOB, 64); // weight 100
        vm.warp(game.activationTime());
        payFees(router, 1 ether);
        vm.prank(CREATOR);
        router.buyAndReward(0.3 ether, 1);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        uint256 pot = 12_000_000e18;
        near(game.earned(ALICE), pot * 220 / 320, 1e9);
        near(game.earned(BOB), pot * 100 / 320, 1e9);
        vm.prank(ALICE);
        game.claimRewards();
        near(token.balanceOf(ALICE), pot * 220 / 320, 1e9);
    }

    function testFeesDuringPresaleDropAfterIt() public {
        buyTile(ALICE, 0);
        payFees(router, 1 ether);
        vm.prank(CREATOR);
        router.buyAndReward(0.3 ether, 1);
        vm.warp(game.activationTime());
        eq(game.earned(ALICE), 0);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 12_000_000e18, 1e9);
    }

    // ───────── direct ETH deposit: only what is sent ─────────
    function testDirectDepositSpendsExactlyWhatIsSent() public {
        payFees(router, 1 ether); // 0.3 holders, 0.7 creator already waiting
        vm.deal(CREATOR, 5 ether);
        uint256 quoted = buyer.amountFor(0.05 ether); // $100 at $2,000
        vm.prank(CREATOR);
        router.depositAndReward{value: 0.05 ether}(quoted);
        eq(CREATOR.balance, 4.95 ether);
        eq(game.rewardPot(), quoted);
        eq(router.holderEth(), 0.3 ether);
        eq(router.creatorEth(), 0.7 ether);
        eq(address(router).balance, 1 ether);
        eq(router.totalDirectEth(), 0.05 ether);
        eq(token.allowance(CREATOR, address(router)), 0);
    }

    function testDirectDepositIsNeverSplitWithCreator() public {
        payable(address(router)).transfer(1 ether); // unsplit fees
        vm.deal(CREATOR, 1 ether);
        vm.prank(CREATOR);
        router.depositAndReward{value: 0.05 ether}(1);
        eq(router.holderEth(), 0.3 ether); // only the 1 ether of fees was split
        eq(router.creatorEth(), 0.7 ether);
        eq(router.totalEthReceived(), 1 ether);
        eq(game.rewardPot(), buyer.amountFor(0.05 ether));
    }

    function testRejectedDirectDepositKeepsYourEth() public {
        vm.deal(CREATOR, 1 ether);
        uint256 tooMany = buyer.amountFor(0.05 ether) + 1;
        vm.prank(CREATOR);
        vm.expectRevert();
        router.depositAndReward{value: 0.05 ether}(tooMany);
        eq(CREATOR.balance, 1 ether);
        eq(game.rewardPot(), 0);
    }

    function testDirectDepositRulesEnforced() public {
        vm.deal(STRANGER, 1 ether);
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.depositAndReward{value: 1}(1);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadAmount.selector);
        router.depositAndReward(1);
    }

    // ───────── admin-controlled share ─────────
    function setShare(uint256 bps) internal {
        vm.prank(CREATOR);
        router.setHolderBps(bps);
    }

    function testNewShareAppliesToLaterFeesOnly() public {
        payFees(router, 1 ether);
        setShare(6000);
        eq(router.holderEth(), 0.3 ether); // unchanged
        payFees(router, 1 ether);
        eq(router.holderEth(), 0.9 ether);
        eq(router.creatorEth(), 1.1 ether);
    }

    function testUnsyncedAndEscrowedFeesKeepTheOldShare() public {
        payable(address(router)).transfer(1 ether); // arrived, not yet split
        escrow.credit{value: 1 ether}(address(router)); // waiting to be claimed
        setShare(0);
        eq(router.holderEth(), 0.6 ether);
        eq(router.creatorEth(), 1.4 ether);
        eq(escrow.balanceOf(address(router)), 0);
    }

    function testLoweringShareCannotTakeHolderMoney() public {
        payFees(router, 1 ether);
        setShare(0);
        vm.prank(CREATOR);
        router.withdrawCreator();
        eq(CREATOR.balance, 0.7 ether);
        eq(router.holderEth(), 0.3 ether);
        eq(address(router).balance, 0.3 ether);
    }

    function testShareLimitsZeroAndHundred() public {
        setShare(10_000);
        payFees(router, 1 ether);
        eq(router.holderEth(), 1 ether);
        setShare(0);
        payFees(router, 1 ether);
        eq(router.holderEth(), 1 ether);
        eq(router.creatorEth(), 1 ether);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadConfig.selector);
        router.setHolderBps(10_001);
    }

    function testOnlyCreatorChangesShare() public {
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.setHolderBps(1);
        vm.prank(CREATOR);
        router.setOperator(STRANGER); // being the buyer gives no say over the split
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.setHolderBps(1);
        eq(router.holderBps(), 3000);
    }

    function testBrokenEscrowDoesNotBlockShareChange() public {
        Router r = new Router(IFeeEscrow(address(new BrokenEscrow())), IRewardPool(address(game)), buyer, CREATOR, 3000);
        payable(address(r)).transfer(1 ether);
        vm.prank(CREATOR);
        r.setHolderBps(5000);
        eq(r.holderEth(), 0.3 ether);
        eq(r.holderBps(), 5000);
    }

    // ───────── protections ─────────
    function testOnlyOperatorBuys() public {
        payFees(router, 1 ether);
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.buyAndReward(0.3 ether, 1);
    }

    function testCannotSpendCreatorShareOrZero() public {
        payFees(router, 1 ether);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadAmount.selector);
        router.buyAndReward(0.3 ether + 1, 1);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadAmount.selector);
        router.buyAndReward(0, 1);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadAmount.selector);
        router.buyAndReward(0.3 ether, 0);
    }

    function testMinimumTokensEnforced() public {
        payFees(router, 1 ether);
        vm.prank(CREATOR);
        vm.expectRevert();
        router.buyAndReward(0.3 ether, 12_000_000e18 + 1);
        eq(router.holderEth(), 0.3 ether);
    }

    function testDishonestBuyerCannotTakeHolderEth() public {
        Router r = newRouter(new ThiefBuyer());
        payFees(r, 1 ether);
        vm.prank(CREATOR);
        vm.expectRevert(Router.BadSwap.selector);
        r.buyAndReward(0.3 ether, 1);
        eq(address(r).balance, 1 ether);
    }

    function testReentrancyBlocked() public {
        Router r = newRouter(new ReenteringBuyer());
        payFees(r, 1 ether);
        vm.prank(CREATOR);
        vm.expectRevert(Router.Reentrancy.selector);
        r.buyAndReward(0.3 ether, 1);
    }

    function testCreatorWithdrawsOnlyItsShare() public {
        payFees(router, 1 ether);
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.withdrawCreator();
        vm.prank(CREATOR);
        router.withdrawCreator();
        eq(CREATOR.balance, 0.7 ether);
        eq(address(router).balance, 0.3 ether);
        vm.prank(CREATOR);
        vm.expectRevert(Router.NothingToWithdraw.selector);
        router.withdrawCreator();
    }

    function testOnlyCreatorSetsOperator() public {
        vm.prank(STRANGER);
        vm.expectRevert(Router.NotAllowed.selector);
        router.setOperator(STRANGER);
        vm.prank(CREATOR);
        router.setOperator(STRANGER);
        payFees(router, 1 ether);
        vm.prank(STRANGER);
        router.buyAndReward(0.3 ether, 1);
    }

    // ───────── the game's new rewarder rule ─────────
    function testStrangersStillCannotDeposit() public {
        vm.prank(STRANGER);
        vm.expectRevert(VT.NotOwner.selector);
        game.depositReward(1);
    }

    function testRewarderCanOnlyBeSetOnce() public {
        Router other = newRouter(buyer);
        vm.expectRevert(VT.RewarderAlreadySet.selector);
        game.setRewarder(address(other));
        vm.expectRevert(VT.RewarderAlreadySet.selector);
        game.setRewarder(address(0));
    }

    function testRewarderMustBeAContractForThisGame() public {
        VT other = new VT(IERC20(address(token)), price, address(0xBEEF), 0, 2 days, 365 days);
        vm.expectRevert(VT.BadConfig.selector);
        other.setRewarder(STRANGER); // a plain wallet
        vm.expectRevert(VT.BadConfig.selector);
        other.setRewarder(address(router)); // belongs to another game
        vm.expectRevert();
        other.setRewarder(address(escrow)); // not a reward contract
    }

    // ───────── ETH takeover rewards arrive automatically ─────────
    function takeover() internal returns (uint256 share) {
        buyTile(ALICE, 0);
        vm.warp(game.activationTime());
        (, uint256 cost,) = game.quote(0);
        buyTile(BOB, 0);
        share = cost * 5 / 100 * 80 / 100;
    }

    function testTakeoverSendsHolderEthStraightToRouter() public {
        uint256 share = takeover();
        require(share > 0, "share");
        eq(router.holderEth(), share);
        eq(router.totalGameEth(), share);
        eq(game.pendingHolderEth(), 0);
        eq(address(router).balance, share);
    }

    function testGameEthIsNotSplitOrCountedAsFees() public {
        uint256 share = takeover();
        router.sync();
        eq(router.creatorEth(), 0);
        eq(router.totalEthReceived(), 0);
        payFees(router, 1 ether);
        eq(router.holderEth(), share + 0.3 ether);
        eq(router.creatorEth(), 0.7 ether);
        vm.prank(CREATOR);
        router.setHolderBps(0); // changing the fee share leaves takeover rewards alone
        eq(router.holderEth(), share + 0.3 ether);
    }

    function testTakeoverRewardsCanBeBoughtAsVantage() public {
        uint256 share = takeover();
        vm.prank(CREATOR);
        router.buyAndReward(share, 1);
        eq(token.balanceOf(address(game)), buyer.amountFor(share));
    }

    function testCreatorCannotWithdrawGameEth() public {
        takeover();
        vm.prank(CREATOR);
        vm.expectRevert(Router.NothingToWithdraw.selector);
        router.withdrawCreator();
    }

    function testEarlierEthCatchesUpAndFlushWorks() public {
        VT other = new VT(IERC20(address(token)), price, address(0xBEEF), 0, 2 days, 365 days);
        VT saved = game;
        game = other;
        uint256 share = takeover(); // before any reward contract exists
        eq(other.pendingHolderEth(), share);
        Router late = newRouter(buyer);
        other.setRewarder(address(late));
        vm.prank(STRANGER); // anyone may deliver it
        other.flushHolderEth();
        eq(late.holderEth(), share);
        eq(other.pendingHolderEth(), 0);
        game = saved;
    }

    function testOnlyTheGameCanAddGameEth() public {
        vm.prank(ALICE);
        vm.expectRevert(Router.NotAllowed.selector);
        router.addGameEth{value: 1}();
    }

    function testBrokenRewardContractNeverBlocksTakeovers() public {
        VT other = new VT(IERC20(address(token)), price, address(0xBEEF), 0, 2 days, 365 days);
        other.setRewarder(address(new BrokenSink(address(other))));
        game = other;
        uint256 share = takeover(); // succeeds anyway
        (VT.Account memory seller) = other.getAccount(ALICE);
        require(seller.ethCredit > 0, "seller paid");
        eq(other.pendingHolderEth(), share);
        vm.expectRevert(VT.TransferFailed.selector);
        other.flushHolderEth();
    }

    function testOnlyOwnerSetsRewarder() public {
        vm.prank(STRANGER);
        vm.expectRevert(VT.NotOwner.selector);
        game.setRewarder(STRANGER);
    }

    function testBadConfigRejected() public {
        vm.expectRevert(Router.BadConfig.selector);
        new Router(IFeeEscrow(address(escrow)), IRewardPool(address(game)), buyer, CREATOR, 10_001);
        vm.expectRevert(Router.BadConfig.selector);
        new Router(IFeeEscrow(address(escrow)), IRewardPool(address(game)), buyer, CREATOR, 0);
    }

    receive() external payable {}
}
