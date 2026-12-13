// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TavernFCCardsTestBase} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";

/// @dev v4 async PvC ghost-team battles.
/// Starter token layout for the first claimer: players 1-6 (templates 0-5),
/// coaches 7-8 (templates 0-1). Legal five in slot order [GK, DEF, MID, MID,
/// FWD] = tokens [6, 5, 3, 4, 1], coach token 7. Second claimer is +8.
contract TavernFCCardsBattleTest is TavernFCCardsTestBase {
    function setUp() public override {
        super.setUp();
        vm.roll(1000);
        _claim(alice);
        _claim(bob);
    }

    function _five(uint256 base) internal pure returns (uint256[5] memory) {
        return [base + 6, base + 5, base + 3, base + 4, base + 1];
    }

    function _ones() internal pure returns (uint8[5] memory) { return [uint8(1), 1, 1, 1, 1]; }

    function _saveGhosts() internal {
        vm.prank(alice);
        cards.saveGhostTeam(_five(0), 7, 0);
        vm.prank(bob);
        cards.saveGhostTeam(_five(8), 15, 1);
    }

    function _start(address challenger, address defender, bytes32 secret) internal returns (uint256 id) {
        bytes32 commitment = keccak256(abi.encode(challenger, secret, defender, cards.battleNonce(challenger)));
        vm.prank(challenger);
        id = cards.startBattle(defender, commitment);
    }

    /// @dev Recompute the seed + score exactly as revealBattle will.
    function _expected(uint256 battleId, bytes32 secret) internal view returns (uint8 hg, uint8 ag) {
        TavernFCCards.Battle memory b = cards.battleOf(battleId);
        bytes32 seed = keccak256(
            abi.encode(secret, blockhash(b.commitBlock + 1), battleId, b.challengerHash, b.defenderHash)
        );
        return cards.computeBattleScore(
            seed, b.challengerTemplates, b.challengerLevels, b.challengerCoach, b.challengerFormation,
            b.defenderTemplates, b.defenderLevels, b.defenderCoach, b.defenderFormation
        );
    }

    function testCatalogTablesMirrorFrontend() public view {
        assertEq(cards.playerPosition(5), 0); // GK
        assertEq(cards.playerPosition(4), 1); // DEF
        assertEq(cards.playerPosition(7), 2); // MID
        assertEq(cards.playerPosition(13), 3); // FWD
        assertEq(cards.playerPosition(12), 0); // Epic GK
        (uint8 spd, uint8 sho, uint8 pas, uint8 def, uint8 phy) = cards.playerBaseStats(13);
        assertEq(spd, 88); assertEq(sho, 90); assertEq(pas, 76); assertEq(def, 42); assertEq(phy, 64);
        (spd, sho, pas, def, phy) = cards.playerBaseStats(0);
        assertEq(spd, 68); assertEq(sho, 62); assertEq(pas, 48); assertEq(def, 28); assertEq(phy, 45);
        (uint8 style, uint8 power) = cards.coachBattleInfo(5);
        assertEq(style, 3); assertEq(power, 84);
        (style, power) = cards.coachBattleInfo(1);
        assertEq(style, 1); assertEq(power, 52);
    }

    function testSaveGhostValidatesAndEnumerates() public {
        _saveGhosts();
        assertEq(cards.ghostCount(), 2);
        TavernFCCards.GhostTeam memory g = cards.ghostTeamOf(alice);
        assertTrue(g.exists);
        assertEq(g.version, 1);
        assertEq(g.playerTemplates[0], 5); // GK slot
        assertEq(g.playerTemplates[4], 0); // FWD slot
        assertEq(g.coachTemplate, 0);
        assertTrue(g.snapshotHash != bytes32(0));

        TavernFCCards.GhostTeam[] memory page = cards.ghostTeams(1, 10);
        assertEq(page.length, 1);
        assertEq(page[0].owner, bob);
        assertEq(cards.ghostTeams(5, 10).length, 0);

        // Re-save bumps version, changes hash, does not duplicate enumeration.
        vm.prank(alice);
        cards.saveGhostTeam(_five(0), 8, 1);
        TavernFCCards.GhostTeam memory g2 = cards.ghostTeamOf(alice);
        assertEq(g2.version, 2);
        assertEq(g2.coachTemplate, 1);
        assertTrue(g2.snapshotHash != g.snapshotHash);
        assertEq(cards.ghostCount(), 2);
    }

    function testSaveGhostRejectsIllegalTeams() public {
        // Wrong slot order: FWD in the GK slot.
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.WrongPosition.selector, uint8(0)));
        cards.saveGhostTeam([uint256(1), 5, 3, 4, 6], 7, 0);
        // Duplicate token.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.DuplicateToken.selector);
        cards.saveGhostTeam([uint256(6), 5, 3, 3, 1], 7, 0);
        // Someone else's card.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.NotTokenOwner.selector);
        cards.saveGhostTeam(_five(8), 7, 0);
        // Coach in a player slot / player as coach.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.NotPlayerCard.selector);
        cards.saveGhostTeam([uint256(7), 5, 3, 4, 1], 8, 0);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.NotCoachCard.selector);
        cards.saveGhostTeam(_five(0), 2, 0);
        // Bad formation.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.InvalidFormation.selector);
        cards.saveGhostTeam(_five(0), 7, 2);
    }

    /// @dev Premium cards are optional collectible/tradable extras only:
    /// neither a premium player nor a premium coach may enter a ghost team.
    /// Arena strength comes from free soulbound cards alone.
    function testSaveGhostRejectsPremiumPlayerAndCoach() public {
        vm.deal(alice, 10 ether);
        // Premium GK pack (type 1) always mints a GK template, so it would
        // fit the GK slot if premium were allowed; premium coach pack type 2.
        uint256 premiumGk = _premium(alice, 1);
        assertTrue(cards.cardOf(premiumGk).premium);
        assertEq(cards.playerPosition(cards.cardOf(premiumGk).templateId), 0);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.PremiumCardNotAllowed.selector);
        cards.saveGhostTeam([premiumGk, uint256(5), 3, 4, 1], 7, 0);

        uint256 premiumCoach = _premium(alice, 2);
        assertTrue(cards.cardOf(premiumCoach).premium);
        assertEq(cards.cardOf(premiumCoach).kind, cards.KIND_COACH());
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.PremiumCardNotAllowed.selector);
        cards.saveGhostTeam(_five(0), premiumCoach, 0);

        // Soulbound Arena points cannot upgrade a premium collectible either.
        assertEq(cards.upgradeCost(premiumGk), 0);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.PremiumCardNotAllowed.selector);
        cards.upgradePlayer(premiumGk);

        // The same lineup with free soulbound cards still saves fine.
        vm.prank(alice);
        cards.saveGhostTeam(_five(0), 7, 0);
        assertTrue(cards.ghostTeamOf(alice).exists);
    }

    function _premium(address who, uint8 pack) internal returns (uint256 id) {
        bytes32 sec = keccak256(abi.encode(who, pack, cards.premiumNonce(who)));
        bytes32 c = keccak256(abi.encode(who, sec, pack, cards.premiumNonce(who)));
        vm.prank(who);
        cards.commitPremiumPack{value: 0.5 ether}(pack, c);
        vm.roll(vm.getBlockNumber() + 2);
        vm.prank(who);
        id = cards.revealPremiumPack(sec);
    }

    function testStartBattleGuardsAndSnapshotLock() public {
        bytes32 secret = keccak256("alice-secret");
        // No ghosts yet.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.NoGhostTeam.selector);
        cards.startBattle(bob, bytes32(uint256(1)));

        _saveGhosts();
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.CannotBattleSelf.selector);
        cards.startBattle(alice, bytes32(uint256(1)));

        uint256 id = _start(alice, bob, secret);
        (bool pending, uint256 pendingId) = cards.pendingBattleOf(alice);
        assertTrue(pending);
        assertEq(pendingId, id);
        TavernFCCards.Battle memory b = cards.battleOf(id);
        assertEq(b.challenger, alice);
        assertEq(b.defender, bob);
        assertEq(b.defenderFormation, 1);

        // One pending battle per challenger.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.BattlePending.selector);
        cards.startBattle(bob, bytes32(uint256(2)));

        // Re-saving ghosts after start must not rewrite the locked battle.
        vm.prank(bob);
        cards.saveGhostTeam(_five(8), 16, 0);
        vm.prank(alice);
        cards.saveGhostTeam(_five(0), 8, 1);
        TavernFCCards.Battle memory locked = cards.battleOf(id);
        assertEq(locked.defenderHash, b.defenderHash);
        assertEq(locked.challengerHash, b.challengerHash);
        assertEq(locked.defenderFormation, 1);
        assertEq(locked.challengerCoach, 0);
    }

    function testRevealVerifiesScoreOnchain() public {
        _saveGhosts();
        bytes32 secret = keccak256("alice-secret");
        uint256 id = _start(alice, bob, secret);

        // Too early: future blockhash not known yet.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.RevealTooEarly.selector);
        cards.revealBattle(id, secret, 0, 0);

        vm.roll(vm.getBlockNumber() + 2);
        (uint8 hg, uint8 ag) = _expected(id, secret);

        // Only the challenger may reveal.
        vm.prank(bob);
        vm.expectRevert(TavernFCCards.NotChallenger.selector);
        cards.revealBattle(id, secret, hg, ag);
        // Wrong secret.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.BadSecret.selector);
        cards.revealBattle(id, keccak256("wrong"), hg, ag);
        // Fake score reverts with the true computed score.
        uint8 fake = uint8((uint256(hg) + 1) % 11);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.ResultMismatch.selector, hg, ag));
        cards.revealBattle(id, secret, fake, ag);

        // Honest reveal records result + W/L/D for both sides.
        vm.prank(alice);
        (uint8 rg, uint8 rag, uint8 winner) = cards.revealBattle(id, secret, hg, ag);
        assertEq(rg, hg);
        assertEq(rag, ag);
        assertEq(winner, hg > ag ? 1 : (ag > hg ? 2 : 0));
        TavernFCCards.Battle memory b = cards.battleOf(id);
        assertEq(b.state, 1);
        assertTrue(b.seed != bytes32(0));
        (bool pending,) = cards.pendingBattleOf(alice);
        assertFalse(pending);
        (uint256 aw, uint256 al, uint256 ad) = cards.battleRecordOf(alice);
        (uint256 bw, uint256 bl, uint256 bd) = cards.battleRecordOf(bob);
        assertEq(aw + al + ad, 1);
        assertEq(bw + bl + bd, 1);
        assertEq(aw, bl);
        assertEq(al, bw);
        assertEq(ad, bd);

        // No double reveal.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.BattleNotPending.selector);
        cards.revealBattle(id, secret, hg, ag);
    }

    function testExpireForfeitsAndFreesChallenger() public {
        _saveGhosts();
        uint256 id = _start(alice, bob, keccak256("s1"));
        vm.expectRevert(TavernFCCards.BattleNotExpired.selector);
        cards.expireBattle(id);

        vm.roll(vm.getBlockNumber() + 251);
        // Reveal window passed.
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.RevealWindowExpired.selector);
        cards.revealBattle(id, keccak256("s1"), 0, 0);
        // Anyone may expire it: challenger loss, defender win.
        vm.prank(carol);
        cards.expireBattle(id);
        assertEq(cards.battleOf(id).state, 2);
        (, uint256 al,) = cards.battleRecordOf(alice);
        (uint256 bw,,) = cards.battleRecordOf(bob);
        assertEq(al, 1);
        assertEq(bw, 1);

        // Starting again after an expired pending battle auto-forfeits it.
        uint256 id2 = _start(alice, bob, keccak256("s2"));
        vm.roll(vm.getBlockNumber() + 251);
        uint256 id3 = _start(alice, bob, keccak256("s3"));
        assertEq(cards.battleOf(id2).state, 2);
        assertEq(cards.battleOf(id3).state, 0);
        (, al,) = cards.battleRecordOf(alice);
        assertEq(al, 2);
    }

    /// @dev Fixed vector shared with tests/game.test.ts: locks the TS mirror
    /// in src/game/battle.ts to the contract formula.
    function testScoreVectorMatchesTypeScriptMirror() public view {
        uint8[5] memory home = [uint8(5), 4, 2, 3, 0];
        uint8[5] memory away = [uint8(5), 4, 2, 3, 1];
        bytes32 seed = bytes32(uint256(0x1111111111111111111111111111111111111111111111111111111111111111));
        (uint8 hg, uint8 ag) = cards.computeBattleScore(seed, home, _ones(), 0, 0, away, _ones(), 1, 1);
        assertEq(hg, 3);
        assertEq(ag, 4);
    }

    function testScoreDeterministicBoundedAndSkillMatters() public view {
        uint8[5] memory strong = [uint8(11), 4, 7, 10, 13]; // Legendary GK/FW, Rare+Epic MID
        uint8[5] memory common = [uint8(5), 4, 2, 3, 0];
        uint256 wins;
        uint256 losses;
        uint256 strongGoals;
        uint256 commonGoals;
        for (uint256 i = 0; i < 200; ++i) {
            bytes32 seed = keccak256(abi.encode("seed", i));
            (uint8 hg, uint8 ag) = cards.computeBattleScore(seed, strong, _ones(), 5, 0, common, _ones(), 0, 0);
            (uint8 hg2, uint8 ag2) = cards.computeBattleScore(seed, strong, _ones(), 5, 0, common, _ones(), 0, 0);
            assertEq(hg, hg2);
            assertEq(ag, ag2);
            assertLe(hg, 10);
            assertLe(ag, 10);
            if (hg > ag) wins++;
            else if (ag > hg) losses++;
            strongGoals += hg;
            commonGoals += ag;
        }
        assertGt(wins, losses);
        assertGt(strongGoals, commonGoals);
    }

    function testWinPointsSoulboundAndUpgrade() public {
        _saveGhosts();
        // Play until alice wins or draws (seed unknown at commit; loop pairs
        // across days so the pair cap does not block the first award).
        uint256 before = cards.pointsOf(alice);
        bool awarded;
        for (uint256 i = 0; i < 20 && !awarded; ++i) {
            bytes32 secret = keccak256(abi.encode("points", i));
            uint256 id = _start(alice, bob, secret);
            vm.roll(vm.getBlockNumber() + 2);
            (uint8 hg, uint8 ag) = _expected(id, secret);
            vm.prank(alice);
            cards.revealBattle(id, secret, hg, ag);
            if (hg >= ag) {
                awarded = true;
                assertEq(cards.pointsOf(alice), before + (hg > ag ? 10 : 3));
                if (hg > ag) assertEq(cards.pointsOf(bob), 0); // loser: no points, pays nothing
            }
            vm.warp(block.timestamp + 1 days);
        }
        assertTrue(awarded);
    }

    function testUpgradeSpendsPointsAndLevelsSnapshot() public {
        _saveGhosts();
        // Earn points across days until alice can afford level 2 (10 points).
        for (uint256 i = 0; i < 40 && cards.pointsOf(alice) < 10; ++i) {
            bytes32 secret = keccak256(abi.encode("earn", i));
            uint256 id = _start(alice, bob, secret);
            vm.roll(vm.getBlockNumber() + 2);
            (uint8 hg, uint8 ag) = _expected(id, secret);
            vm.prank(alice);
            cards.revealBattle(id, secret, hg, ag);
            vm.warp(block.timestamp + 1 days);
        }
        assertGe(cards.pointsOf(alice), 10);
        uint256 bal = cards.pointsOf(alice);
        assertEq(cards.cardLevelOf(1), 1);
        assertEq(cards.upgradeCost(1), 10);
        vm.prank(alice);
        cards.upgradePlayer(1);
        assertEq(cards.cardLevelOf(1), 2);
        assertEq(cards.pointsOf(alice), bal - 10);
        assertEq(cards.upgradeCost(1), 20);
        // Re-saved ghost snapshot carries the level into battle scoring.
        vm.prank(alice);
        cards.saveGhostTeam(_five(0), 7, 0);
        assertEq(cards.ghostTeamOf(alice).playerLevels[4], 2);
        // Not owner / coach / insufficient points revert.
        vm.prank(bob);
        vm.expectRevert(TavernFCCards.NotTokenOwner.selector);
        cards.upgradePlayer(1);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.NotPlayerCard.selector);
        cards.upgradePlayer(7);
    }

    function testForfeitAwardsNoPoints() public {
        _saveGhosts();
        uint256 id = _start(alice, bob, keccak256("abandon"));
        vm.roll(vm.getBlockNumber() + 251);
        cards.expireBattle(id);
        assertEq(cards.pointsOf(alice), 0);
        assertEq(cards.pointsOf(bob), 0);
    }
}
