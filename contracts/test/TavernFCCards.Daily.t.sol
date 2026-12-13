// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TavernFCCardsTestBase} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";

contract TavernFCCardsDailyTest is TavernFCCardsTestBase {
    bytes32 internal secret = keccak256("alice-secret");

    function setUp() public override {
        super.setUp();
        vm.warp(20000 days + 3600);
        vm.roll(1000);
        _claim(alice);
    }

    function _commit(address who, bytes32 sec) internal {
        bytes32 c = keccak256(abi.encode(who, sec, cards.currentDay()));
        vm.prank(who);
        cards.commitDailyPack(c);
    }

    function _reveal(address who, bytes32 sec) internal returns (uint256) {
        vm.roll(vm.getBlockNumber() + 2);
        vm.prank(who);
        return cards.revealDailyPack(sec);
    }

    function test_Daily_RequiresStarter() public {
        bytes32 c = keccak256(abi.encode(bob, secret, cards.currentDay()));
        vm.prank(bob);
        vm.expectRevert(TavernFCCards.StarterPackRequired.selector);
        cards.commitDailyPack(c);
    }

    function test_Daily_CommitRevealMintsOneSoulboundPlayer() public {
        _commit(alice, secret);
        uint256 id = _reveal(alice, secret);
        assertEq(id, 9);
        assertEq(cards.ownerOf(id), alice);
        TavernFCCards.Card memory card = cards.cardOf(id);
        assertEq(card.kind, cards.KIND_PLAYER());
        assertEq(card.rarity, cards.playerTemplateRarity(card.templateId));
        assertEq(cards.dailyStreak(alice), 1);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.Soulbound.selector);
        cards.transferFrom(alice, bob, id);
    }

    function test_Daily_OnePerDay() public {
        _commit(alice, secret);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.DailyPackAlreadyCommittedToday.selector);
        cards.commitDailyPack(bytes32(uint256(1)));
        _reveal(alice, secret);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.DailyPackAlreadyCommittedToday.selector);
        cards.commitDailyPack(bytes32(uint256(2)));
        // next UTC day works again
        vm.warp(vm.getBlockTimestamp() + 1 days);
        _commit(alice, keccak256("day2"));
        _reveal(alice, keccak256("day2"));
        assertEq(cards.dailyStreak(alice), 2);
    }

    function test_Daily_BadSecretAndTooEarly() public {
        _commit(alice, secret);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.RevealTooEarly.selector);
        cards.revealDailyPack(secret);
        vm.roll(vm.getBlockNumber() + 2);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.BadSecret.selector);
        cards.revealDailyPack(keccak256("wrong"));
    }

    function test_Daily_ExpiredPackForfeitedNoReroll() public {
        _commit(alice, secret);
        vm.roll(vm.getBlockNumber() + cards.REVEAL_WINDOW_BLOCKS() + 1);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.RevealWindowExpired.selector);
        cards.revealDailyPack(secret);
        // same day cannot re-commit for a re-roll
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.DailyPackAlreadyCommittedToday.selector);
        cards.commitDailyPack(bytes32(uint256(3)));
        // next day the expired pack is forfeited and a fresh commit works
        vm.warp(vm.getBlockTimestamp() + 1 days);
        _commit(alice, keccak256("fresh"));
        _reveal(alice, keccak256("fresh"));
        assertEq(cards.dailyStreak(alice), 1);
    }

    function test_Daily_SevenDayStreakMintsRareCoach() public {
        for (uint256 d = 0; d < 7; d++) {
            bytes32 sec = keccak256(abi.encode("day", d));
            _commit(alice, sec);
            _reveal(alice, sec);
            vm.warp(vm.getBlockTimestamp() + 1 days);
        }
        assertEq(cards.dailyStreak(alice), 7);
        // 8 starter + 7 daily players + 1 bonus coach
        assertEq(cards.balanceOf(alice), 16);
        TavernFCCards.Card memory coach = cards.cardOf(16);
        assertEq(coach.kind, cards.KIND_COACH());
        assertEq(coach.rarity, cards.RARITY_RARE());
    }

    function test_Daily_BrokenStreakResets() public {
        _commit(alice, secret);
        _reveal(alice, secret);
        vm.warp(vm.getBlockTimestamp() + 3 days);
        _commit(alice, keccak256("back"));
        _reveal(alice, keccak256("back"));
        assertEq(cards.dailyStreak(alice), 1);
    }

    function testFuzz_Daily_RarityAlwaysMatchesTemplate(bytes32 sec, uint256 warpDays) public {
        vm.warp(vm.getBlockTimestamp() + bound(warpDays, 0, 365) * 1 days);
        _commit(alice, sec);
        uint256 id = _reveal(alice, sec);
        TavernFCCards.Card memory card = cards.cardOf(id);
        assertEq(card.rarity, cards.playerTemplateRarity(card.templateId));
        assertLe(card.rarity, 3);
    }
}
