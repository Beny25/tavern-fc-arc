// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import {TavernFCCardsTestBase} from "./TavernFCCards.Base.t.sol";
import {TavernFCCards} from "../TavernFCCards.sol";
contract TavernFCCardsV3Test is TavernFCCardsTestBase {
 function setUp() public override { super.setUp(); vm.deal(alice,10 ether); vm.deal(bob,10 ether); vm.roll(1000); }
 function testTeamUniqueValidated() public {
  vm.prank(alice); cards.createTeam("Bandit FC",3);
  (string memory n,uint8 l,bool e)=cards.teamOf(alice); assertEq(n,"Bandit FC"); assertEq(l,3); assertTrue(e);
  vm.prank(bob); vm.expectRevert(TavernFCCards.TeamNameTaken.selector); cards.createTeam("bandit fc",1);
  vm.prank(bob); vm.expectRevert(TavernFCCards.InvalidTeamName.selector); cards.createTeam("Bad! FC",1);
  vm.prank(bob); vm.expectRevert(TavernFCCards.InvalidTeamName.selector); cards.createTeam("123456789012345678901",1);
 }
 function _premium(address who,uint8 pack) internal returns(uint256 id){
  bytes32 sec=keccak256(abi.encode(who,pack,cards.premiumNonce(who)));
  bytes32 c=keccak256(abi.encode(who,sec,pack,cards.premiumNonce(who)));
  vm.prank(who); cards.commitPremiumPack{value:0.5 ether}(pack,c);
  vm.roll(vm.getBlockNumber()+2); vm.prank(who); id=cards.revealPremiumPack(sec);
 }
 function testPremiumPacksTradableAndPools() public {
  uint256 p=_premium(alice,0); assertTrue(cards.cardOf(p).premium); assertTrue(cards.cardOf(p).templateId!=5&&cards.cardOf(p).templateId!=8&&cards.cardOf(p).templateId!=11&&cards.cardOf(p).templateId!=12);
  uint256 g=_premium(alice,1); assertTrue(cards.cardOf(g).templateId==5||cards.cardOf(g).templateId==8||cards.cardOf(g).templateId==12||cards.cardOf(g).templateId==11);
  uint256 c=_premium(alice,2); assertEq(cards.cardOf(c).kind,1);
  vm.prank(alice); cards.transferFrom(alice,bob,p); assertEq(cards.ownerOf(p),bob);
 }
 function testMarketplacePremiumOnlyNoFee() public {
  _claim(alice);
  vm.prank(alice); vm.expectRevert(TavernFCCards.NotPremium.selector); cards.listPremium(1,1 ether);
  uint256 id=_premium(alice,0);
  vm.prank(alice); cards.listPremium(id,1 ether);
  vm.prank(bob); cards.buyPremium{value:1 ether}(id);
  assertEq(cards.ownerOf(id),bob); assertEq(cards.proceeds(alice),1 ether);
  uint256 before=alice.balance; vm.prank(alice); cards.withdrawProceeds(); assertEq(alice.balance,before+1 ether);
 }
 function testPremiumPendingAntiReroll() public {
  bytes32 sec=keccak256("x"); bytes32 c=keccak256(abi.encode(alice,sec,uint8(0),uint256(0)));
  vm.prank(alice); cards.commitPremiumPack{value:0.5 ether}(0,c);
  vm.prank(alice); vm.expectRevert(TavernFCCards.PremiumPackPending.selector); cards.commitPremiumPack{value:0.5 ether}(1,c);
 }
}
