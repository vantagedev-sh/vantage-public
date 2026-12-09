// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VantageTerritories as VT} from "../src/VantageTerritories.sol";
import {TestEthUsdFeed} from "../src/testnet/TestEthUsdFeed.sol";
import {IPriceFeed} from "../src/Interfaces.sol";

interface Vm {
    function warp(uint256) external;
    function getBlockTimestamp() external view returns (uint256);
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
}

/// @dev Tries to re-enter withdrawEth while receiving ETH.
contract Reenterer {
    VT private immutable game;
    bool public blocked;

    constructor(VT g) {
        game = g;
    }

    function claim(uint256 id) external payable {
        game.acquire{value: msg.value}(id, msg.value);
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

/// @dev Stands in for the later gacha contract.
contract Booster {
    function boost(VT g, uint256 id, uint256 bps) external {
        g.setBoost(id, bps);
    }
}

contract VantageTerritoriesTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    VT game;
    TestEthUsdFeed feed;

    address constant TREASURY = address(0xBEEF);
    address constant ALICE = address(0xA11CE);
    address constant BOB = address(0xB0B);
    address constant CAROL = address(0xCA201);

    int256 constant ETH_USD = 2000e8; // $2,000 per ETH, 8 decimals like Chainlink
    uint256 constant MAX_AGE = 30 days;
    uint256 constant PRESALE = 2 days;
    uint256 constant T0 = 1_000_000;
    uint256 constant STANDARD = 0; // weight 100
    uint256 constant PRIME = 18; // weight 200
    uint256 constant CORE = 27; // weight 300

    function setUp() public {
        vm.warp(T0);
        feed = new TestEthUsdFeed(ETH_USD);
        game = new VT(TREASURY, IPriceFeed(address(feed)), MAX_AGE, PRESALE);
        address[3] memory users = [ALICE, BOB, CAROL];
        for (uint256 i; i < 3; i++) vm.deal(users[i], 10 ether);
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

    function buy(address who, uint256 id) internal returns (uint256 cost) {
        (, cost) = game.quote(id);
        vm.prank(who);
        game.acquire{value: cost}(id, cost);
    }

    function start() internal {
        game.startPresale();
    }

    function activate() internal {
        start();
        vm.warp(game.activationTime());
    }

    // ───────── manual presale start ─────────
    function testNothingCanBeBoughtBeforeStart() public {
        eq(game.startTime(), 0);
        (, uint256 cost) = game.quote(0);
        vm.prank(ALICE);
        vm.expectRevert(VT.NotStarted.selector);
        game.acquire{value: cost}(0, cost);
    }

    function testOnlyOwnerStartsPresaleOnce() public {
        vm.prank(ALICE);
        vm.expectRevert(VT.NotOwner.selector);
        game.startPresale();
        start();
        eq(game.startTime(), T0);
        eq(game.activationTime(), T0 + PRESALE);
        vm.expectRevert(VT.AlreadyStarted.selector);
        game.startPresale();
    }

    function testOwnerCanDepositAndProcessBeforeStart() public {
        game.depositReward{value: 1 ether}();
        game.processDrop();
        eq(game.rewardPot(), 1 ether);
        eq(game.earned(ALICE), 0);
        eq(game.getState().nextDrop, 0);
    }

    // ───────── prices ─────────
    function testPresalePricesByTier() public {
        eq(game.priceUsdOf(STANDARD), 2e6);
        eq(game.priceUsdOf(PRIME), 3e6);
        eq(game.priceUsdOf(CORE), 4e6);
        (, uint256 w) = game.quote(STANDARD);
        eq(w, 0.001 ether); // $2 at $2,000 per ETH
        (, w) = game.quote(CORE);
        eq(w, 0.002 ether);
        start();
        eq(game.priceUsdOf(STANDARD), 2e6);
    }

    function testUnclaimedPricesDoubleAfterPresale() public {
        activate();
        eq(game.priceUsdOf(STANDARD), 4e6);
        eq(game.priceUsdOf(PRIME), 6e6);
        eq(game.priceUsdOf(CORE), 8e6);
    }

    function testPresaleClaimGoesToTreasury() public {
        start();
        uint256 cost = buy(ALICE, STANDARD);
        eq(game.ethCredit(TREASURY), cost);
        eq(game.rewardPot(), 0);
        eq(game.priceUsdOf(STANDARD), 2.4e6);
    }

    function testPresaleBlocksTakeoverUntilExactActivation() public {
        start();
        buy(ALICE, STANDARD);
        vm.warp(game.activationTime() - 1);
        (, uint256 cost) = game.quote(STANDARD);
        vm.prank(BOB);
        vm.expectRevert(VT.PresaleNoTakeover.selector);
        game.acquire{value: cost}(STANDARD, cost);
        vm.warp(game.activationTime());
        buy(BOB, STANDARD);
    }

    function testPresaleWalletLimitEndsAtActivation() public {
        start();
        for (uint256 i; i < 5; i++) buy(ALICE, i);
        (, uint256 cost) = game.quote(5);
        vm.prank(ALICE);
        vm.expectRevert(VT.PresaleLimit.selector);
        game.acquire{value: cost}(5, cost);
        vm.warp(game.activationTime());
        buy(ALICE, 5);
    }

    function testDollarPriceHoldsWhenEthMoves() public {
        start();
        (, uint256 before) = game.quote(STANDARD);
        eq(before, 0.001 ether);
        feed.setPrice(4000e8); // ETH doubles
        (uint256 usd, uint256 afterWei) = game.quote(STANDARD);
        eq(usd, 2e6); // still $2
        eq(afterWei, 0.0005 ether); // so half the ETH
        feed.setPrice(1000e8); // ETH halves
        (, afterWei) = game.quote(STANDARD);
        eq(afterWei, 0.002 ether);
        // An owned tile's takeover price is also a dollar price.
        feed.setPrice(2000e8);
        buy(ALICE, STANDARD);
        vm.warp(game.activationTime());
        feed.setPrice(4000e8);
        (usd, afterWei) = game.quote(STANDARD);
        eq(usd, 2.4e6);
        eq(afterWei, 0.0006 ether);
    }

    function testBadOrStalePriceBlocksBuying() public {
        start();
        feed.setPrice(0);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(STANDARD);
        feed.setPrice(-5);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(STANDARD);
        feed.setPrice(ETH_USD);
        game.quote(STANDARD);
        vm.warp(block.timestamp + MAX_AGE);
        game.quote(STANDARD);
        vm.warp(block.timestamp + 1);
        vm.expectRevert(VT.BadPrice.selector);
        game.quote(STANDARD);
        feed.setPrice(ETH_USD); // refreshing the feed fixes it
        game.quote(STANDARD);
    }

    function testStateShowsPriceEvenWhenStale() public {
        vm.warp(block.timestamp + MAX_AGE + 5);
        VT.State memory st = game.getState();
        eq(st.ethUsd, 2000e6);
        eq(st.maxPriceAge, MAX_AGE);
        require(block.timestamp - st.priceUpdatedAt > MAX_AGE, "stale");
    }

    // ───────── payments ─────────
    function testSlippageUnderpayAndRefund() public {
        start();
        (, uint256 cost) = game.quote(0);
        vm.startPrank(ALICE);
        vm.expectRevert(VT.PriceExceedsMax.selector);
        game.acquire{value: cost}(0, cost - 1);
        vm.expectRevert(VT.Underpaid.selector);
        game.acquire{value: cost - 1}(0, cost);
        game.acquire{value: cost + 77}(0, cost);
        eq(game.ethCredit(ALICE), 77);
        uint256 beforeBal = ALICE.balance;
        game.withdrawEth();
        eq(ALICE.balance - beforeBal, 77);
        vm.expectRevert(VT.NothingToWithdraw.selector);
        game.withdrawEth();
        vm.stopPrank();
    }

    function testCannotBuyOwnOrMissing() public {
        start();
        buy(ALICE, 0);
        vm.warp(game.activationTime());
        (, uint256 cost) = game.quote(0);
        vm.prank(ALICE);
        vm.expectRevert(VT.AlreadyYours.selector);
        game.acquire{value: cost}(0, cost);
        vm.expectRevert(VT.BadTerritory.selector);
        game.priceUsdOf(256);
    }

    function testPausedBlocksBuying() public {
        start();
        game.setPaused(true);
        (, uint256 cost) = game.quote(0);
        vm.prank(ALICE);
        vm.expectRevert(VT.Paused.selector);
        game.acquire{value: cost}(0, cost);
    }

    function testWithdrawIsReentrancySafe() public {
        start();
        Reenterer r = new Reenterer(game);
        vm.deal(address(r), 1 ether);
        r.claim{value: 1 ether}(0);
        vm.warp(game.activationTime());
        buy(BOB, 0); // r is the seller and is credited
        r.pull();
        require(r.blocked(), "reentry not blocked");
        eq(game.ethCredit(address(r)), 0);
    }

    // ───────── takeovers and rewards ─────────
    function testTakeoverSplitAndPriceStep() public {
        start();
        uint256 first = buy(ALICE, STANDARD);
        vm.warp(game.activationTime());
        uint256 cost = buy(BOB, STANDARD);
        eq(cost, first * 12 / 10);
        uint256 fee = cost * 5 / 100;
        eq(game.ethCredit(ALICE), cost - fee);
        eq(game.rewardPot(), fee * 80 / 100);
        eq(game.ethCredit(TREASURY), first + fee - fee * 80 / 100);
        eq(game.priceUsdOf(STANDARD), 2.88e6);
    }

    function testDropPaysHoldersInEth() public {
        start();
        buy(ALICE, STANDARD);
        vm.warp(game.activationTime());
        uint256 cost = buy(BOB, STANDARD);
        uint256 pot = cost * 5 / 100 * 80 / 100;
        eq(game.earned(BOB), 0); // the drop isn't due yet
        vm.warp(game.getState().nextDrop + 1 hours);
        near(game.earned(BOB), pot, 1e6);
        uint256 beforeBal = BOB.balance;
        vm.prank(BOB);
        game.claimRewards();
        near(BOB.balance - beforeBal, pot, 1e6);
        eq(game.earned(BOB), 0);
        vm.prank(BOB);
        vm.expectRevert(VT.NothingToWithdraw.selector);
        game.claimRewards();
    }

    function testDepositSplitsByWeight() public {
        start();
        buy(ALICE, STANDARD); // weight 100
        buy(BOB, CORE); // weight 300
        vm.warp(game.activationTime());
        game.depositReward{value: 1 ether}();
        vm.warp(game.getState().nextDrop);
        // Both held the same time from activation, so shares follow weight: 1/4 and 3/4.
        near(game.earned(ALICE), 0.25 ether, 1e9);
        near(game.earned(BOB), 0.75 ether, 1e9);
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
        buy(ALICE, center);
        eq(game.weightOf(ALICE), 100);
        buy(ALICE, ids[0]);
        eq(game.weightOf(ALICE), 220); // two tiles at 110
        for (uint256 i = 1; i < n; i++) buy(ALICE, ids[i]);
        uint256 full = game.weightOf(ALICE);
        buy(BOB, center);
        eq(game.weightOf(BOB), 100);
        eq(full - game.weightOf(ALICE), 220); // 160 for the tile plus 10 on each of 6 neighbors
        eq(game.totalWeight(), game.weightOf(ALICE) + game.weightOf(BOB));
    }

    function testNoBonusAcrossSectors() public {
        activate();
        buy(ALICE, 63);
        buy(ALICE, 64);
        eq(game.weightOf(ALICE), 200);
    }

    function testTiersCount() public view {
        uint256 core;
        uint256 prime;
        uint256 standard;
        for (uint256 i; i < 256; i++) {
            uint256 w = game.baseWeightOf(i);
            if (w == 300) core++;
            else if (w == 200) prime++;
            else standard++;
        }
        eq(core, 16);
        eq(prime, 48);
        eq(standard, 192);
    }

    // ───────── boosts ─────────
    function testBoostSetOnceCappedAndClearedOnTakeover() public {
        activate();
        buy(ALICE, STANDARD);
        Booster b = new Booster();
        vm.prank(ALICE);
        vm.expectRevert(VT.NotOwner.selector);
        game.setBooster(address(b));
        vm.expectRevert(VT.BadConfig.selector);
        game.setBooster(ALICE); // not a contract
        game.setBooster(address(b));
        vm.expectRevert(VT.BoosterAlreadySet.selector);
        game.setBooster(address(b));

        vm.prank(ALICE);
        vm.expectRevert(VT.NotBooster.selector);
        game.setBoost(STANDARD, 500);
        vm.expectRevert(VT.BadBoost.selector);
        b.boost(game, STANDARD, 1001);
        vm.expectRevert(VT.BadTerritory.selector);
        b.boost(game, 1, 500); // unowned

        b.boost(game, STANDARD, 1000);
        eq(game.weightOf(ALICE), 110);
        eq(game.totalWeight(), 110);
        b.boost(game, STANDARD, 500);
        eq(game.weightOf(ALICE), 105);

        buy(BOB, STANDARD);
        eq(game.boostBps(STANDARD), 0);
        eq(game.weightOf(ALICE), 0);
        eq(game.weightOf(BOB), 100);
        eq(game.totalWeight(), 100);
    }
}
