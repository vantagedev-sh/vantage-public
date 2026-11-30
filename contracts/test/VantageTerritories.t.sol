// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories as VT} from "../src/VantageTerritories.sol";
import {TestVantage} from "../src/testnet/TestVantage.sol";
import {TestPriceSource} from "../src/testnet/TestPriceSource.sol";
import {IERC20} from "../src/Interfaces.sol";

interface Vm {
    function warp(uint256) external;
    function getBlockTimestamp() external view returns (uint256);
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
    function expectRevert() external;
}

/// @dev Tries to re-enter withdrawEth while receiving ETH.
contract Reenterer {
    VT private immutable game;
    bool public blocked;

    constructor(VT g) {
        game = g;
    }

    function claim(uint256 id, uint256 cost) external payable {
        game.acquireWithEth{value: msg.value}(id, cost);
    }

    function pull() external {
        game.withdrawEth();
    }

    receive() external payable {
        try game.withdrawEth() {}
        catch (bytes memory err) {
            blocked = bytes4(err) == VT.Reentrancy.selector;
        }
    }
}

contract VantageTerritoriesTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    VT game;
    TestVantage token;
    TestPriceSource price;

    address constant TREASURY = address(0xBEEF);
    address constant ALICE = address(0xA11CE);
    address constant BOB = address(0xB0B);
    address constant CAROL = address(0xCA201);

    uint256 constant ETH_USD = 2000e6; // $2,000
    uint256 constant TOKEN_USD = 5e13; // $0.00005 -> $50K market cap
    uint256 constant PRESALE = 5 days;
    uint256 constant T0 = 1_000_000;

    function setUp() public {
        vm.warp(T0);
        token = new TestVantage();
        price = new TestPriceSource(ETH_USD, TOKEN_USD);
        game = new VT(IERC20(address(token)), price, TREASURY, 0, PRESALE, 60 days);
        address[3] memory users = [ALICE, BOB, CAROL];
        for (uint256 i; i < 3; i++) {
            vm.deal(users[i], 10 ether);
            token.transfer(users[i], 50_000_000e18);
            vm.prank(users[i]);
            token.approve(address(game), type(uint256).max);
        }
        token.approve(address(game), type(uint256).max);
    }

    // ───────── helpers ─────────
    function eq(uint256 a, uint256 b) internal pure {
        require(a == b, string.concat("not equal: ", str(a), " vs ", str(b)));
    }

    function near(uint256 a, uint256 b, uint256 tol) internal pure {
        require(a + tol >= b && b + tol >= a, string.concat("not near: ", str(a), " vs ", str(b)));
    }

    function str(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 n;
        for (uint256 x = v; x != 0; x /= 10) n++;
        bytes memory b = new bytes(n);
        for (; v != 0; v /= 10) b[--n] = bytes1(uint8(48 + v % 10));
        return string(b);
    }

    function buyEth(address who, uint256 id) internal returns (uint256 cost) {
        (, cost,) = game.quote(id);
        vm.prank(who);
        game.acquireWithEth{value: cost}(id, cost);
    }

    function buyToken(address who, uint256 id) internal returns (uint256 cost) {
        (,, cost) = game.quote(id);
        vm.prank(who);
        game.acquireWithToken(id, cost);
    }

    function activate() internal {
        vm.warp(game.activationTime());
    }

    // ───────── presale ─────────
    function testPresalePriceAndPrimaryToTreasury() public {
        (uint256 usd, uint256 w, uint256 t) = game.quote(0);
        eq(usd, 1e6);
        eq(w, 0.0005 ether);
        eq(t, 20_000e18);
        buyEth(ALICE, 0);
        buyToken(ALICE, 1);
        eq(game.ethCredit(TREASURY), w);
        eq(game.tokenCredit(TREASURY), t);
        eq(game.pendingHolderEth(), 0);
    }

    function testPresaleBlocksTakeoverUntilExactActivation() public {
        buyEth(ALICE, 0);
        vm.warp(game.activationTime() - 1);
        (, uint256 cost,) = game.quote(0);
        vm.prank(BOB);
        vm.expectRevert(VT.PresaleNoTakeover.selector);
        game.acquireWithEth{value: cost}(0, cost);
        activate();
        buyEth(BOB, 0);
    }

    function testPresaleWalletLimitEndsAtActivation() public {
        for (uint256 i; i < 5; i++) buyEth(ALICE, i);
        (, uint256 cost,) = game.quote(5);
        vm.prank(ALICE);
        vm.expectRevert(VT.PresaleLimit.selector);
        game.acquireWithEth{value: cost}(5, cost);
        activate();
        buyEth(ALICE, 5);
    }

    function testNotStarted() public {
        VT later = new VT(IERC20(address(token)), price, TREASURY, T0 + 100, PRESALE, 60 days);
        vm.prank(ALICE);
        vm.expectRevert(VT.NotStarted.selector);
        later.acquireWithEth{value: 1 ether}(0, 1 ether);
    }

    // ───────── payments ─────────
    function testSlippageUnderpayAndRefund() public {
        (, uint256 cost, uint256 tcost) = game.quote(0);
        vm.startPrank(ALICE);
        vm.expectRevert(VT.PriceExceedsMax.selector);
        game.acquireWithEth{value: cost}(0, cost - 1);
        vm.expectRevert(VT.PriceExceedsMax.selector);
        game.acquireWithToken(0, tcost - 1);
        vm.expectRevert(VT.Underpaid.selector);
        game.acquireWithEth{value: cost - 1}(0, cost);
        game.acquireWithEth{value: cost + 77}(0, cost);
        eq(game.ethCredit(ALICE), 77);
        uint256 beforeBal = ALICE.balance;
        game.withdrawEth();
        eq(ALICE.balance - beforeBal, 77);
        vm.expectRevert(VT.NothingToWithdraw.selector);
        game.withdrawEth();
        vm.stopPrank();
    }

    function testCannotBuyOwnOrMissing() public {
        buyEth(ALICE, 0);
        activate();
        (, uint256 cost,) = game.quote(0);
        vm.prank(ALICE);
        vm.expectRevert(VT.AlreadyYours.selector);
        game.acquireWithEth{value: cost}(0, cost);
        vm.expectRevert(VT.BadTerritory.selector);
        game.quote(256);
    }

    function testZeroStaleAndFuturePricesRevert() public {
        price.setPrices(0, TOKEN_USD);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(0);
        price.setPrices(ETH_USD, 0);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(0);
        price.setPrices(ETH_USD, TOKEN_USD);
        vm.warp(T0 + 60 days);
        game.quote(0);
        vm.warp(T0 + 60 days + 1);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(0);
        vm.warp(T0 - 1);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(0);
    }

    function testTakeoverEthSplit() public {
        buyEth(ALICE, 0);
        activate();
        uint256 cost = buyEth(BOB, 0);
        eq(cost, 0.0006 ether); // $1.20
        uint256 fee = cost * 5 / 100;
        eq(game.ethCredit(ALICE), cost - fee);
        eq(game.pendingHolderEth(), fee * 80 / 100);
        eq(game.ethCredit(TREASURY), 0.0005 ether + fee - fee * 80 / 100);
        eq(game.priceUsdOf(0), 1.44e6);
    }

    function testTakeoverTokenSplitGoesToRewards() public {
        buyEth(ALICE, 0);
        activate();
        uint256 cost = buyToken(BOB, 0);
        uint256 fee = cost * 5 / 100;
        eq(game.tokenCredit(ALICE), cost - fee);
        eq(game.ethCredit(ALICE), 0);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        near(game.earned(BOB), fee * 80 / 100, 1e6);
        vm.prank(ALICE);
        game.withdrawToken();
        vm.prank(BOB);
        game.claimRewards();
    }

    // ───────── levels ─────────
    function testLevelNeedsHoldAndNeverDrops() public {
        price.setPrices(ETH_USD, 6e14); // $600K
        game.checkpoint(); // ignored during presale
        eq(game.candidateLevel(), 0);
        activate();
        eq(game.claimPriceUsd(), 1e6);
        game.checkpoint();
        eq(game.candidateLevel(), 2);
        vm.warp(vm.getBlockTimestamp() + 1 hours - 1);
        game.checkpoint();
        eq(game.level(), 0);
        vm.warp(vm.getBlockTimestamp() + 1);
        game.checkpoint();
        eq(game.level(), 2);
        eq(game.claimPriceUsd(), 5e6);
        price.setPrices(ETH_USD, TOKEN_USD);
        game.checkpoint();
        eq(game.level(), 2);
    }

    function testLowerSampleRestartsTimer() public {
        activate();
        price.setPrices(ETH_USD, 2e14); // $200K
        game.checkpoint();
        vm.warp(vm.getBlockTimestamp() + 50 minutes);
        price.setPrices(ETH_USD, TOKEN_USD);
        game.checkpoint();
        price.setPrices(ETH_USD, 2e14);
        game.checkpoint();
        vm.warp(vm.getBlockTimestamp() + 20 minutes);
        game.checkpoint();
        eq(game.level(), 0);
        vm.warp(vm.getBlockTimestamp() + 40 minutes);
        game.checkpoint();
        eq(game.level(), 1);
    }

    function testLevelsDoNotChangeOwnedPrice() public {
        buyEth(ALICE, 0);
        activate();
        price.setPrices(ETH_USD, 2e15);
        game.checkpoint();
        vm.warp(vm.getBlockTimestamp() + 1 hours);
        game.checkpoint();
        eq(game.priceUsdOf(0), 1.2e6);
        eq(game.priceUsdOf(1), 8e6);
    }

    // ───────── neighbors and weight ─────────
    function testNeighborsSymmetricAndInsideSector() public view {
        for (uint256 a; a < 256; a++) {
            (uint256[6] memory ids, uint256 n) = game.neighborsOf(a);
            require(n >= 2 && n <= 6, "count");
            for (uint256 i; i < n; i++) {
                uint256 b = ids[i];
                require(b != a && b / 64 == a / 64, "sector");
                (uint256[6] memory back, uint256 m) = game.neighborsOf(b);
                bool found;
                for (uint256 j; j < m; j++) {
                    if (back[j] == a) found = true;
                }
                require(found, "asymmetric");
                for (uint256 j; j < i; j++) require(ids[j] != b, "duplicate");
            }
        }
    }

    function testFullNeighborBonusAndRemoval() public {
        activate();
        uint256 center = 9; // row 1, column 1
        (uint256[6] memory ids, uint256 n) = game.neighborsOf(center);
        eq(n, 6);
        buyEth(ALICE, center);
        eq(game.weightOf(ALICE), 100);
        buyEth(ALICE, ids[0]);
        eq(game.weightOf(ALICE), 220); // two tiles at 110
        for (uint256 i = 1; i < n; i++) buyEth(ALICE, ids[i]);
        uint256 full = game.weightOf(ALICE);
        buyEth(BOB, center);
        eq(game.weightOf(BOB), 100);
        eq(full - game.weightOf(ALICE), 220); // 160 for the tile plus 10 on each of 6 neighbors
        eq(game.totalWeight(), game.weightOf(ALICE) + game.weightOf(BOB));
    }

    function testNoBonusAcrossSectors() public {
        activate();
        buyEth(ALICE, 63);
        buyEth(ALICE, 64);
        eq(game.weightOf(ALICE), 200);
    }

    function testFuzzWeightsMatchBruteForce(uint256 seed) public {
        activate();
        address[3] memory users = [ALICE, BOB, CAROL];
        address[256] memory owners;
        for (uint256 k; k < 40; k++) {
            uint256 r = uint256(keccak256(abi.encode(seed, k)));
            uint256 id = r % 24;
            address who = users[(r >> 32) % 3];
            if (owners[id] == who) continue;
            buyToken(who, id);
            owners[id] = who;
        }
        uint256 sum;
        for (uint256 u; u < 3; u++) {
            uint256 expected;
            for (uint256 id; id < 24; id++) {
                if (owners[id] != users[u]) continue;
                expected += game.baseWeightOf(id);
                (uint256[6] memory ids, uint256 n) = game.neighborsOf(id);
                for (uint256 i; i < n; i++) {
                    if (owners[ids[i]] == users[u]) expected += 10;
                }
            }
            eq(game.weightOf(users[u]), expected);
            sum += expected;
        }
        eq(game.totalWeight(), sum);
    }

    // ───────── tiers ─────────
    function testTierLayout() public view {
        uint256[4] memory count; // index = weight / 100
        for (uint256 id; id < 256; id++) {
            uint256 w = game.baseWeightOf(id);
            require(w == 100 || w == 200 || w == 300, "weight");
            count[w / 100]++;
            require(w == game.baseWeightOf((id + 64) % 256), "same layout in every sector");
        }
        eq(count[3], 16);
        eq(count[2], 48);
        eq(count[1], 192);
        eq(game.baseWeightOf(27), 300); // row 3, column 3
        eq(game.baseWeightOf(18), 200); // row 2, column 2
        eq(game.baseWeightOf(0), 100);
    }

    function testCoreEarnsThreeTimesStandard() public {
        activate();
        buyEth(ALICE, 27);
        buyEth(BOB, 0);
        game.depositReward(400e18);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 300e18, 1e6);
        near(game.earned(BOB), 100e18, 1e6);
    }

    // ───────── daily drops at 02:00 UTC ─────────
    function testDropTimeIsTwoAmUtc() public view {
        uint256 day = 20_000 days;
        eq(game.dropAfter(day), day + 2 hours);
        eq(game.dropAfter(day + 2 hours - 1), day + 2 hours);
        eq(game.dropAfter(day + 2 hours), day + 1 days + 2 hours); // strictly after
        eq(game.dropAfter(day + 23 hours), day + 1 days + 2 hours);
        eq(game.nextDrop() % 1 days, 2 hours);
        require(game.nextDrop() > game.activationTime(), "after presale");
        require(game.nextDrop() - game.activationTime() <= 1 days, "first one");
    }

    function testNothingUntilFirstDropAfterPresale() public {
        buyEth(ALICE, 0);
        game.depositReward(1000e18);
        vm.warp(game.activationTime());
        eq(game.earned(ALICE), 0);
        vm.warp(game.nextDrop() - 1);
        eq(game.earned(ALICE), 0);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 1000e18, 1e6);
    }

    function testNoSameBlockSniping() public {
        activate();
        buyEth(ALICE, 0);
        buyEth(BOB, 20);
        game.depositReward(1000e18);
        eq(game.earned(ALICE), 0);
        eq(game.earned(BOB), 0);
    }

    /// The snapshot is exactly 02:00 even when nobody touches the contract until later.
    function testBuyerAfterTwoAmGetsNothingFromThatDrop() public {
        activate();
        buyEth(ALICE, 0);
        game.depositReward(1000e18);
        vm.warp(game.nextDrop() + 1);
        buyEth(BOB, 27);
        near(game.earned(ALICE), 1000e18, 1e6);
        eq(game.earned(BOB), 0);
    }

    // ───────── split by time held ─────────
    /// A full first period: presale ends exactly at a 02:00 drop, so it lasts 24 hours.
    function fullPeriodGame() internal returns (uint256 end) {
        vm.warp(game.nextDrop()); // closes the first (short) period with an empty pot
        game.processDrop();
        return game.nextDrop();
    }

    function testLastHourBuyerGetsOneHourOfTwentyFour() public {
        buyEth(ALICE, 0);
        uint256 end = fullPeriodGame();
        game.depositReward(240e18);
        vm.warp(end - 1 hours);
        buyEth(BOB, 0);
        vm.warp(end);
        near(game.earned(ALICE), 230e18, 1e6);
        near(game.earned(BOB), 10e18, 1e6);
    }

    function testLastSecondBuyerGetsAlmostNothing() public {
        buyEth(ALICE, 0);
        uint256 end = fullPeriodGame();
        game.depositReward(86_400e18);
        vm.warp(end - 1);
        buyEth(BOB, 0);
        vm.warp(end);
        near(game.earned(ALICE), 86_399e18, 1e6);
        near(game.earned(BOB), 1e18, 1e6);
    }

    function testPresaleHoldingTimeDoesNotCount() public {
        buyEth(ALICE, 0); // five days before the presale ends
        vm.warp(game.activationTime() - 1);
        buyEth(BOB, 7);
        game.depositReward(1000e18);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 500e18, 1e6);
        near(game.earned(BOB), 500e18, 1e6);
    }

    /// The rate is per day: holding for ten days earns ten daily shares, not a bigger one.
    function testLongHolderGetsNoExtraRate() public {
        buyEth(ALICE, 0);
        uint256 end = fullPeriodGame();
        vm.warp(end + 9 days);
        buyEth(BOB, 7); // exactly at a period start
        game.depositReward(1000e18);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 500e18, 1e6);
        near(game.earned(BOB), 500e18, 1e6);
    }

    function testHoldingTimeResetsEachPeriodEvenWithEmptyPot() public {
        buyEth(ALICE, 0);
        uint256 end = fullPeriodGame();
        vm.warp(end - 12 hours);
        buyEth(BOB, 0); // Alice 12h, Bob 12h, nothing in the pot
        vm.warp(end + 6 hours);
        buyEth(ALICE, 0); // new period: Bob 6h, Alice 18h
        game.depositReward(240e18);
        vm.warp(end + 1 days);
        near(game.earned(ALICE), 180e18, 1e6);
        near(game.earned(BOB), 60e18, 1e6);
    }

    function testDepositTimingDoesNotChangeTheSplit() public {
        buyEth(ALICE, 0);
        uint256 end = fullPeriodGame();
        vm.warp(end - 6 hours);
        buyEth(BOB, 0);
        vm.warp(end - 1);
        game.depositReward(240e18);
        vm.warp(end);
        near(game.earned(ALICE), 180e18, 1e6);
        near(game.earned(BOB), 60e18, 1e6);
    }

    function testUntouchedHolderIsPaidAcrossManyDrops() public {
        buyEth(ALICE, 0);
        buyEth(CAROL, 7);
        activate();
        // Alice is never counted again; Bob trades and deposits happen over five periods.
        for (uint256 i; i < 5; i++) {
            game.depositReward(100e18);
            vm.warp(game.nextDrop() + 1 hours);
            buyEth(i % 2 == 0 ? BOB : CAROL, 7); // ETH, so no token fees join the pot
        }
        game.processDrop();
        near(game.earned(ALICE), 250e18, 1e6); // exactly half of each day's 100
        uint256 before = game.earned(ALICE);
        vm.prank(ALICE);
        game.claimRewards();
        near(token.balanceOf(ALICE), 50_000_000e18 + before, 1e6);
        eq(game.earned(ALICE), 0);
    }

    function testViewsMatchWhatIsPaid() public {
        buyEth(ALICE, 27);
        uint256 end = fullPeriodGame();
        game.depositReward(1000e18);
        vm.warp(end - 8 hours);
        buyEth(BOB, 0);
        VT.State memory st = game.getState();
        eq(st.periodStart, end - 1 days);
        eq(st.dropWeightTime, 300 * 24 hours + 100 * 8 hours);
        eq(game.dropWeightTimeOf(ALICE), 300 * 24 hours);
        eq(game.dropWeightTimeOf(BOB), 100 * 8 hours);
        eq(game.getAccount(BOB).dropWeightTime, 100 * 8 hours);
        address[] memory who = new address[](2);
        who[0] = ALICE;
        who[1] = BOB;
        uint256[] memory list = game.dropWeightTimes(who);
        eq(list[0] + list[1], st.dropWeightTime);
        uint256 wantAlice = 1000e18 * list[0] / st.dropWeightTime;
        uint256 wantBob = 1000e18 * list[1] / st.dropWeightTime;
        vm.warp(end + 3 hours); // due, not yet recorded
        near(game.earned(ALICE), wantAlice, 1e6);
        near(game.earned(BOB), wantBob, 1e6);
        VT.State memory due = game.getState();
        eq(due.rewardPot, 0);
        eq(due.periodStart, end);
        eq(due.dropWeightTime, 400 * 24 hours);
        eq(game.dropWeightTimeOf(BOB), 100 * 24 hours);
        uint256 a = game.earned(ALICE);
        game.processDrop(); // recording it changes nothing
        eq(game.earned(ALICE), a);
        eq(game.getState().dropWeightTime, due.dropWeightTime);
        eq(game.dropWeightTimeOf(BOB), 100 * 24 hours);
    }

    function testFuzzTimeSplitNeverOverpays(uint256 seed) public {
        address[3] memory users = [ALICE, BOB, CAROL];
        address[8] memory owners;
        activate();
        uint256 deposited;
        for (uint256 k; k < 40; k++) {
            uint256 r = uint256(keccak256(abi.encode(seed, k)));
            vm.warp(vm.getBlockTimestamp() + (r >> 64) % 20 hours);
            uint256 id = r % 8;
            address who = users[(r >> 32) % 3];
            if (owners[id] != who && k < 25) {
                buyToken(who, id);
                owners[id] = who;
            }
            if ((r >> 128) % 3 == 0) {
                game.depositReward(100e18);
                deposited += 100e18;
            }
            if ((r >> 160) % 4 == 0 && game.earned(who) != 0) {
                vm.prank(who);
                game.claimRewards();
            }
            // Open-period holding time always adds up to the total.
            uint256 sum;
            for (uint256 u; u < 3; u++) sum += game.dropWeightTimeOf(users[u]);
            eq(sum, game.getState().dropWeightTime);
        }
        vm.warp(vm.getBlockTimestamp() + 3 days);
        uint256 owed;
        for (uint256 u; u < 3; u++) owed += game.earned(users[u]) + game.tokenCredit(users[u]);
        require(token.balanceOf(address(game)) >= owed + game.tokenCredit(TREASURY), "insolvent");
    }

    function testSellerKeepsDroppedRewards() public {
        activate();
        buyEth(ALICE, 0);
        game.depositReward(1000e18);
        vm.warp(game.nextDrop() + 1 hours);
        buyEth(BOB, 0);
        near(game.earned(ALICE), 1000e18, 1e6);
        eq(game.earned(BOB), 0);
        uint256 beforeBal = token.balanceOf(ALICE);
        vm.prank(ALICE);
        game.claimRewards();
        near(token.balanceOf(ALICE) - beforeBal, 1000e18, 1e6);
    }

    function testDepositAfterDueDropWaitsForTheNext() public {
        activate();
        buyEth(ALICE, 0);
        game.depositReward(1000e18);
        vm.warp(game.nextDrop() + 1);
        game.depositReward(500e18);
        near(game.earned(ALICE), 1000e18, 1e6);
        eq(game.rewardPot(), 500e18);
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 1500e18, 1e6);
        require(game.earned(ALICE) <= 1500e18, "overpaid");
    }

    function testMissedDaysPayThePotOnce() public {
        activate();
        buyEth(ALICE, 0);
        game.depositReward(1000e18);
        vm.warp(game.nextDrop() + 5 days);
        near(game.earned(ALICE), 1000e18, 1e6);
        game.processDrop();
        game.processDrop();
        near(game.earned(ALICE), 1000e18, 1e6);
        eq(game.rewardPot(), 0);
        require(game.nextDrop() > vm.getBlockTimestamp() && game.nextDrop() % 1 days == 2 hours, "rolled");
    }

    function testPotWithNoHoldersWaits() public {
        game.depositReward(1000e18);
        vm.warp(game.activationTime() + 10 days);
        buyEth(ALICE, 0);
        eq(game.earned(ALICE), 0); // not handed to the first buyer immediately
        vm.warp(game.nextDrop());
        near(game.earned(ALICE), 1000e18, 1e6);
    }

    function testTradingNeverPaysMoreThanDepositedAndStaysSolvent() public {
        activate();
        address[3] memory users = [ALICE, BOB, CAROL];
        uint256 deposited;
        for (uint256 k; k < 30; k++) {
            uint256 id = k % 5;
            buyToken(users[k % 3], id);
            if (k % 4 == 0) {
                game.depositReward(100e18);
                deposited += 100e18;
            }
            vm.warp(vm.getBlockTimestamp() + 3 hours);
        }
        vm.warp(vm.getBlockTimestamp() + 10 days);
        // Takeover fee rewards are included in what the contract holds.
        uint256 owedCredit = game.tokenCredit(TREASURY);
        uint256 owedRewards;
        for (uint256 u; u < 3; u++) {
            owedCredit += game.tokenCredit(users[u]);
            owedRewards += game.earned(users[u]);
        }
        require(token.balanceOf(address(game)) >= owedCredit + owedRewards, "insolvent");
        require(owedRewards >= deposited, "deposits not distributed");
    }

    function testOnlyOwnerAdmin() public {
        vm.startPrank(ALICE);
        vm.expectRevert(VT.NotOwner.selector);
        game.depositReward(1);
        vm.expectRevert(VT.NotOwner.selector);
        game.setPaused(true);
        vm.expectRevert(VT.NotOwner.selector);
        game.transferOwnership(ALICE);
        vm.stopPrank();
        vm.prank(ALICE);
        vm.expectRevert(TestPriceSource.NotOwner.selector);
        price.setPrices(1, 1);
    }

    function testHolderEthWaitsAndOwnerCannotTakeIt() public {
        buyEth(ALICE, 0);
        activate();
        uint256 cost = buyEth(BOB, 0);
        uint256 share = cost * 5 / 100 * 80 / 100;
        eq(game.pendingHolderEth(), share); // no reward contract yet
        eq(game.ethCredit(address(this)), 0);
        vm.expectRevert(VT.NothingToWithdraw.selector);
        game.flushHolderEth();
    }

    function outpost() internal pure returns (VT.Outpost memory) {
        return VT.Outpost(42, bytes32("My Base"), bytes32("gm"), bytes32(0), bytes32(0));
    }

    function testOutpostPermissionsAndResetOnTakeover() public {
        buyEth(ALICE, 0);
        vm.prank(BOB);
        vm.expectRevert(VT.NotTerritoryOwner.selector);
        game.saveOutpost(0, outpost());
        vm.prank(ALICE);
        game.saveOutpost(0, outpost());
        eq(game.getOutposts(0, 1)[0].style, 42);
        activate();
        buyEth(BOB, 0);
        eq(game.getOutposts(0, 1)[0].style, 0);
        require(game.getOutposts(0, 1)[0].name == bytes32(0), "name not reset");
        // Buying it back must not restore the old design.
        buyEth(ALICE, 0);
        eq(game.getOutposts(0, 1)[0].style, 0);
    }

    function testOutpostTextLimits() public {
        buyEth(ALICE, 0);
        VT.Outpost memory o = outpost();
        o.name = bytes32(type(uint256).max); // 32 bytes
        vm.prank(ALICE);
        vm.expectRevert(VT.TextTooLong.selector);
        game.saveOutpost(0, o);
        o = outpost();
        o.msg2 = bytes32(type(uint256).max);
        vm.prank(ALICE);
        vm.expectRevert(VT.TextTooLong.selector);
        game.saveOutpost(0, o);
        o.msg2 = bytes32(type(uint256).max << 128); // exactly 16 bytes
        o.name = bytes32(type(uint256).max << 64); // exactly 24 bytes
        vm.prank(ALICE);
        game.saveOutpost(0, o);
    }

    function testPauseStopsBuyingNotWithdrawals() public {
        buyEth(ALICE, 0);
        activate();
        buyToken(BOB, 0);
        buyEth(ALICE, 0);
        game.setPaused(true);
        (, uint256 cost,) = game.quote(1);
        vm.prank(CAROL);
        vm.expectRevert(VT.Paused.selector);
        game.acquireWithEth{value: cost}(1, cost);
        vm.warp(vm.getBlockTimestamp() + 1 days);
        vm.startPrank(ALICE);
        game.claimRewards();
        game.withdrawToken();
        vm.stopPrank();
        vm.prank(BOB);
        game.withdrawEth();
    }

    function testReentrancyBlocked() public {
        Reenterer r = new Reenterer(game);
        (, uint256 cost,) = game.quote(0);
        r.claim{value: cost + 100}(0, cost);
        r.pull();
        require(r.blocked(), "reentry not blocked");
    }

    function testReadsPaginate() public {
        buyEth(ALICE, 255);
        VT.Territory[] memory list = game.getTerritories(250, 99);
        eq(list.length, 6);
        require(list[5].owner == ALICE, "owner");
        eq(list[0].priceUsd, 1e6);
        eq(game.getAccount(ALICE).presaleClaims, 1);
        eq(game.getState().totalWeight, 100);
    }

    receive() external payable {}
}
