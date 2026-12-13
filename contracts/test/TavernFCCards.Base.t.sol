// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {TavernFCCards} from "../TavernFCCards.sol";

/// @dev Contract wallet with NO onERC721Received; can only call claimStarterPack.
contract PlainWallet {
    function claim(TavernFCCards c) external {
        c.claimStarterPack();
    }

    function sendCard(TavernFCCards c, address to, uint256 id) external {
        c.transferFrom(address(this), to, id);
    }
}

abstract contract TavernFCCardsTestBase is Test {
    TavernFCCards internal cards;
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    function setUp() public virtual {
        cards = new TavernFCCards();
    }

    function _claim(address who) internal {
        vm.prank(who);
        cards.claimStarterPack();
    }

    /// @dev expected rarity of slot i (0..7) of the starter pack: all Common.
    function _slotKind(uint256 i) internal pure returns (uint8) {
        return i < 6 ? 0 : 1;
    }

    function _slotTemplate(uint256 i) internal pure returns (uint8) {
        return uint8(i < 6 ? i : i - 6);
    }
}
