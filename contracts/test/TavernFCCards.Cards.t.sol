// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TavernFCCardsTestBase} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";

contract TavernFCCardsCardsTest is TavernFCCardsTestBase {
    // ---------- template rarity helpers ----------
    function test_PlayerTemplateRarity_FullTable() public view {
        uint8[14] memory expected = [0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 2, 3];
        for (uint8 i = 0; i < 14; i++) {
            assertEq(cards.playerTemplateRarity(i), expected[i], "player rarity");
        }
    }

    function test_CoachTemplateRarity_FullTable() public view {
        assertEq(cards.coachTemplateRarity(0), 0);
        assertEq(cards.coachTemplateRarity(1), 0);
        assertEq(cards.coachTemplateRarity(2), 1);
        assertEq(cards.coachTemplateRarity(3), 1);
        assertEq(cards.coachTemplateRarity(4), 2);
        assertEq(cards.coachTemplateRarity(5), 3);
    }

    function test_PlayerTemplateRarity_RevertsOutOfRange() public {
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.InvalidPlayerTemplate.selector, uint8(14)));
        cards.playerTemplateRarity(14);
    }

    function test_CoachTemplateRarity_RevertsOutOfRange() public {
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.InvalidCoachTemplate.selector, uint8(6)));
        cards.coachTemplateRarity(6);
    }

    function testFuzz_PlayerTemplateRarity_RevertsAbove13(uint8 id) public {
        id = uint8(bound(id, 14, 255));
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.InvalidPlayerTemplate.selector, id));
        cards.playerTemplateRarity(id);
    }

    function testFuzz_CoachTemplateRarity_RevertsAbove5(uint8 id) public {
        id = uint8(bound(id, 6, 255));
        vm.expectRevert(abi.encodeWithSelector(TavernFCCards.InvalidCoachTemplate.selector, id));
        cards.coachTemplateRarity(id);
    }

    // ---------- cardOf ----------
    function test_CardOf_RevertsForNonexistentToken() public {
        vm.expectRevert(abi.encodeWithSignature("ERC721NonexistentToken(uint256)", 1));
        cards.cardOf(1);
        _claim(alice);
        vm.expectRevert(abi.encodeWithSignature("ERC721NonexistentToken(uint256)", 9));
        cards.cardOf(9);
        vm.expectRevert(abi.encodeWithSignature("ERC721NonexistentToken(uint256)", 0));
        cards.cardOf(0);
    }

    function test_CardOf_KindsMatchSlots() public {
        _claim(alice);
        assertEq(cards.cardOf(6).kind, cards.KIND_PLAYER());
        assertEq(cards.cardOf(7).kind, cards.KIND_COACH());
        assertEq(cards.cardOf(8).templateId, 1);
    }

    function test_CardsAreSoulbound() public {
        _claim(alice);
        vm.startPrank(alice);
        vm.expectRevert(TavernFCCards.Soulbound.selector);
        cards.transferFrom(alice, bob, 1);
        vm.expectRevert(TavernFCCards.Soulbound.selector);
        cards.safeTransferFrom(alice, bob, 2);
        vm.stopPrank();
        assertEq(cards.ownerOf(1), alice);
        assertEq(cards.balanceOf(alice), 8);
    }

    function test_CardOf_UnaffectedByLaterClaims() public {
        _claim(alice);
        _claim(bob);
        for (uint256 i = 0; i < 8; i++) {
            assertEq(cards.cardOf(i + 1).templateId, _slotTemplate(i));
        }
    }

    // ---------- cardsOfOwner ----------
    function test_CardsOfOwner_EmptyForNonHolder() public view {
        (uint256[] memory ids, TavernFCCards.Card[] memory cs,) = cards.cardsOfOwner(alice);
        assertEq(ids.length, 0);
        assertEq(cs.length, 0);
    }

    function test_CardsOfOwner_AfterClaim() public {
        _claim(alice);
        _claim(bob);
        (uint256[] memory ids, TavernFCCards.Card[] memory cs, uint8[] memory lv) = cards.cardsOfOwner(bob);
        assertEq(lv[0], 1);
        assertEq(ids.length, 8);
        assertEq(cs.length, 8);
        for (uint256 i = 0; i < 8; i++) {
            assertEq(ids[i], 9 + i);
            assertEq(cs[i].kind, _slotKind(i));
            assertEq(cs[i].templateId, _slotTemplate(i));
            assertEq(cs[i].rarity, 0);
        }
    }


    // ---------- ERC721 sanity on overrides ----------
    function test_SupportsInterface() public view {
        assertTrue(cards.supportsInterface(0x80ac58cd)); // ERC721
        assertTrue(cards.supportsInterface(0x780e9d63)); // ERC721Enumerable
        assertFalse(cards.supportsInterface(0xffffffff));
    }

    function test_Enumerable_TokenByIndexAfterClaims() public {
        _claim(alice);
        _claim(bob);
        assertEq(cards.tokenByIndex(0), 1);
        assertEq(cards.tokenByIndex(15), 16);
        assertEq(cards.tokenOfOwnerByIndex(bob, 0), 9);
    }

    // ---------- fuzz ----------
    function testFuzz_ManyClaimersSequentialUniqueIdsAndFixedRarity(uint8 n, uint256 seed) public {
        uint256 count = bound(n, 1, 40);
        for (uint256 k = 0; k < count; k++) {
            address who = address(uint160(uint256(keccak256(abi.encode(seed, k))) | 0x10000));
            _claim(who);
            uint256 first = k * 8 + 1;
            for (uint256 i = 0; i < 8; i++) {
                assertEq(cards.ownerOf(first + i), who);
                TavernFCCards.Card memory c = cards.cardOf(first + i);
                assertEq(c.kind, _slotKind(i));
                assertEq(c.templateId, _slotTemplate(i));
                assertEq(c.rarity, 0);
            }
        }
        assertEq(cards.totalSupply(), count * 8);
        // rarity of every token still fixed (Common) after all claims
        for (uint256 id = 1; id <= count * 8; id++) {
            assertEq(cards.cardOf(id).rarity, 0);
        }
    }

    function testFuzz_SoulboundBlocksAnyTransfer(uint8 tokenSeed, address to) public {
        vm.assume(to != address(0) && to != alice);
        _claim(alice);
        uint256 id = bound(tokenSeed, 1, 8);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.Soulbound.selector);
        cards.transferFrom(alice, to, id);
        assertEq(cards.ownerOf(id), alice);
    }
}
