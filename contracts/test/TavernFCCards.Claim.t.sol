// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {TavernFCCardsTestBase, PlainWallet} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";
import {Vm} from "forge-std/Vm.sol";

contract TavernFCCardsClaimTest is TavernFCCardsTestBase {
    // ---------- deployment ----------
    function test_Deploy_InitialState() public view {
        assertEq(cards.totalSupply(), 0);
        assertFalse(cards.starterClaimed(alice));
        assertFalse(cards.hasClaimedStarterPack(alice));
        assertEq(cards.STARTER_PLAYER_COUNT(), 6);
        assertEq(cards.STARTER_COACH_COUNT(), 2);
    }

    // ---------- claimStarterPack ----------
    function test_Claim_FirstClaimerGetsIds1To8() public {
        _claim(alice);
        assertEq(cards.balanceOf(alice), 8);
        assertEq(cards.totalSupply(), 8);
        for (uint256 id = 1; id <= 8; id++) {
            assertEq(cards.ownerOf(id), alice);
        }
        assertTrue(cards.starterClaimed(alice));
        assertTrue(cards.hasClaimedStarterPack(alice));
    }

    function test_Claim_SecondClaimerGetsIds9To16() public {
        _claim(alice);
        _claim(bob);
        assertEq(cards.balanceOf(bob), 8);
        for (uint256 id = 9; id <= 16; id++) {
            assertEq(cards.ownerOf(id), bob);
        }
        assertEq(cards.totalSupply(), 16);
    }

    function test_Claim_TemplateOrderAndAllCommon() public {
        _claim(alice);
        for (uint256 i = 0; i < 8; i++) {
            TavernFCCards.Card memory c = cards.cardOf(i + 1);
            assertEq(c.kind, _slotKind(i), "kind");
            assertEq(c.templateId, _slotTemplate(i), "template");
            assertEq(c.rarity, cards.RARITY_COMMON(), "rarity");
        }
    }

    function test_Claim_IdenticalPackContentsForDifferentWallets() public {
        _claim(alice);
        _claim(bob);
        for (uint256 i = 0; i < 8; i++) {
            TavernFCCards.Card memory a = cards.cardOf(i + 1);
            TavernFCCards.Card memory b = cards.cardOf(i + 9);
            assertEq(a.kind, b.kind);
            assertEq(a.templateId, b.templateId);
            assertEq(a.rarity, b.rarity);
        }
    }

    function test_Claim_SecondClaimReverts() public {
        _claim(alice);
        vm.prank(alice);
        vm.expectRevert(TavernFCCards.StarterPackAlreadyClaimed.selector);
        cards.claimStarterPack();
        assertEq(cards.balanceOf(alice), 8);
        assertEq(cards.totalSupply(), 8);
    }

    function test_Claim_FlagIndependentPerWallet() public {
        _claim(alice);
        assertTrue(cards.starterClaimed(alice));
        assertFalse(cards.starterClaimed(bob));
        assertFalse(cards.hasClaimedStarterPack(bob));
        // bob can still claim after alice
        _claim(bob);
        assertTrue(cards.starterClaimed(bob));
        assertFalse(cards.starterClaimed(carol));
    }

    function test_Claim_CardsCannotLeaveSoNoReclaim() public {
        _claim(alice);
        vm.startPrank(alice);
        vm.expectRevert(TavernFCCards.Soulbound.selector);
        cards.transferFrom(alice, bob, 1);
        vm.expectRevert(TavernFCCards.StarterPackAlreadyClaimed.selector);
        cards.claimStarterPack();
        vm.stopPrank();
        assertEq(cards.balanceOf(alice), 8);
        assertEq(cards.totalSupply(), 8);
    }

    function test_Claim_ContractWalletWithoutReceiverCanClaim() public {
        PlainWallet w = new PlainWallet();
        w.claim(cards);
        assertEq(cards.balanceOf(address(w)), 8);
        assertEq(cards.ownerOf(1), address(w));
        assertTrue(cards.starterClaimed(address(w)));
    }

    // ---------- events ----------
    function test_Claim_EmitsStarterPackClaimedAndEightCardMinted() public {
        _claim(alice); // alice takes ids 1..8, so bob's first id is 9
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 9, 0, 0, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 10, 0, 1, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 11, 0, 2, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 12, 0, 3, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 13, 0, 4, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 14, 0, 5, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 15, 1, 0, 0);
        vm.expectEmit(true, true, false, true, address(cards));
        emit TavernFCCards.CardMinted(bob, 16, 1, 1, 0);
        vm.expectEmit(true, false, false, true, address(cards));
        emit TavernFCCards.StarterPackClaimed(bob, 9, 8);
        vm.prank(bob);
        cards.claimStarterPack();
    }

    function test_Claim_EmitsStarterPackClaimedFirstId1() public {
        vm.expectEmit(true, false, false, true, address(cards));
        emit TavernFCCards.StarterPackClaimed(alice, 1, 8);
        _claim(alice);
    }

    function test_Claim_RecordsExactlyEightCardMintedLogs() public {
        vm.recordLogs();
        _claim(alice);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 minted;
        uint256 claimed;
        bytes32 mintedSig = keccak256("CardMinted(address,uint256,uint8,uint8,uint8)");
        bytes32 claimedSig = keccak256("StarterPackClaimed(address,uint256,uint256)");
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] == mintedSig) minted++;
            if (logs[i].topics[0] == claimedSig) claimed++;
        }
        assertEq(minted, 8);
        assertEq(claimed, 1);
    }

    // ---------- tokenURI ----------
    function test_TokenURI_CompactOnchainJson() public {
        _claim(alice);
        assertEq(
            cards.tokenURI(3),
            'data:application/json;utf8,{"name":"Tavern FC Card #3","attributes":'
            '[{"trait_type":"Template","value":2},{"trait_type":"Rarity","value":0},'
            '{"trait_type":"Level","value":1}]}'
        );
    }

    function test_TokenURI_RevertsForNonexistent() public {
        vm.expectRevert(abi.encodeWithSignature("ERC721NonexistentToken(uint256)", 1));
        cards.tokenURI(1);
    }
}
