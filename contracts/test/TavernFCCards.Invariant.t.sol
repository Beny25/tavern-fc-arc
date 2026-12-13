// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TavernFCCardsTestBase} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";

contract TavernFCCardsHandler is Test {
    TavernFCCards public cards;
    address[] public actors;
    uint256 public claims;

    constructor(TavernFCCards c) {
        cards = c;
        for (uint256 i = 0; i < 6; i++) {
            actors.push(makeAddr(string.concat("actor", vm.toString(i))));
        }
    }

    function claim(uint256 seed) external {
        address a = actors[seed % actors.length];
        if (cards.starterClaimed(a)) return;
        vm.prank(a);
        cards.claimStarterPack();
        claims++;
    }

    function transferOne(uint256 fromSeed, uint256 toSeed, uint256 idSeed) external {
        uint256 supply = cards.totalSupply();
        if (supply == 0) return;
        uint256 id = (idSeed % supply) + 1;
        address owner = cards.ownerOf(id);
        address to = actors[toSeed % actors.length];
        fromSeed;
        if (to == owner) return;
        vm.prank(owner);
        try cards.transferFrom(owner, to, id) {
            revert("soulbound transfer succeeded");
        } catch {}
        assertEq(cards.ownerOf(id), owner);
    }
}

contract TavernFCCardsInvariantTest is TavernFCCardsTestBase {
    TavernFCCardsHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new TavernFCCardsHandler(cards);
        targetContract(address(handler));
    }

    function invariant_SupplyIsEightPerClaim() public view {
        assertEq(cards.totalSupply(), handler.claims() * 8);
    }

    function invariant_BalancesSumToSupply() public view {
        uint256 sum;
        for (uint256 i = 0; i < 6; i++) {
            sum += cards.balanceOf(handler.actors(i));
        }
        assertEq(sum, cards.totalSupply());
    }

    function invariant_CardRecordsFixedByTokenId() public view {
        uint256 supply = cards.totalSupply();
        for (uint256 id = 1; id <= supply; id++) {
            TavernFCCards.Card memory c = cards.cardOf(id);
            uint256 slot = (id - 1) % 8;
            assertEq(c.kind, _slotKind(slot));
            assertEq(c.templateId, _slotTemplate(slot));
            assertEq(c.rarity, 0);
        }
    }
}
