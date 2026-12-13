// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title Tavern FC Cards
/// @notice Arc Testnet prototype. Free cards are soulbound (non-transferable):
/// they can never be sold or moved to another wallet, which removes the
/// resale value of multi-wallet farming. Premium cards are optional extra
/// collectibles: tradable, but never usable in the Arena/ghost team — only
/// free soulbound cards can be fielded (enforced in saveGhostTeam). Battle
/// points are soulbound (no transfer function exists) and upgrade player
/// levels onchain; coach XP stays offchain. Async ghost battles are onchain.
/// @dev Daily pack is commit-reveal: the player commits a hash of a secret,
/// then reveals it. Rarity entropy mixes the secret with the hash of the block
/// AFTER the commit block, which nobody knows at commit time, so the secret
/// cannot be ground offline for a Legendary. Odds are fixed in code:
/// Common 60%, Rare 28%, Epic 10%, Legendary 2%. One pack per wallet per
/// UTC day; an unrevealed pack is forfeited (no re-roll). Every 7th
/// consecutive daily reveal also mints a Rare coach. This limits farming to
/// one soulbound card per wallet per day; it is not Sybil-proof identity.
contract TavernFCCards is ERC721, ERC721Enumerable {
    struct Card {
        uint8 kind;
        uint8 templateId;
        uint8 rarity;
        bool premium;
    }

    struct Team { string name; uint8 logoId; bool exists; }
    struct PremiumPack { bytes32 commitment; uint8 packType; uint256 commitBlock; uint256 nonce; }
    struct Listing { address seller; uint256 price; bool active; }

    /// @notice Async PvC "ghost team": a frozen snapshot of one wallet's legal
    /// five (slots GK, DEF, MID, MID, FWD) plus coach. Ownership and positions
    /// are validated at save time; the snapshot templates are what battles use,
    /// so later transfers/re-saves never rewrite a locked battle.
    struct GhostTeam {
        address owner;
        uint256[5] playerTokenIds;
        uint256 coachTokenId;
        uint8[5] playerTemplates;
        uint8[5] playerLevels;
        uint8 coachTemplate;
        uint8 formation; // 0 = Balanced Five, 1 = Front Foot (attack)
        bytes32 snapshotHash;
        uint256 version;
        uint256 updatedBlock;
        bool exists;
    }

    /// @notice One async battle. Both snapshots are copied in at start.
    /// state: 0 pending, 1 revealed, 2 forfeited. winner: 0 draw, 1 challenger, 2 defender.
    struct Battle {
        address challenger;
        address defender;
        bytes32 commitment;
        uint256 commitBlock;
        uint256 nonce;
        uint8[5] challengerTemplates;
        uint8[5] challengerLevels;
        uint8 challengerCoach;
        uint8 challengerFormation;
        bytes32 challengerHash;
        uint8[5] defenderTemplates;
        uint8[5] defenderLevels;
        uint8 defenderCoach;
        uint8 defenderFormation;
        bytes32 defenderHash;
        uint8 state;
        bytes32 seed;
        uint8 challengerGoals;
        uint8 defenderGoals;
        uint8 winner;
    }

    struct BattleRecord { uint256 wins; uint256 losses; uint256 draws; }
    struct PointsDay { uint256 day; uint256 earned; }

    uint8 public constant KIND_PLAYER = 0;
    uint8 public constant KIND_COACH = 1;

    uint8 public constant RARITY_COMMON = 0;
    uint8 public constant RARITY_RARE = 1;
    uint8 public constant RARITY_EPIC = 2;
    uint8 public constant RARITY_LEGENDARY = 3;

    uint8 public constant STARTER_PLAYER_COUNT = 6;
    uint8 public constant STARTER_COACH_COUNT = 2;

    uint8 internal constant ODDS_COMMON = 60;
    uint8 internal constant ODDS_RARE = 28;
    uint8 internal constant ODDS_EPIC = 10;
    uint8 internal constant ODDS_LEGENDARY = 2;
    /// @notice Reveal must land within this many blocks of the commit block
    /// (blockhash is only available for the last 256 blocks).
    uint256 public constant REVEAL_WINDOW_BLOCKS = 250;
    uint8 internal constant PACK_PLAYER = 0;
    uint8 internal constant PACK_GK = 1;
    uint8 internal constant PACK_COACH = 2;
    uint256 public constant PREMIUM_PACK_PRICE = 0.5 ether;
    uint8 internal constant LOGO_COUNT = 8;
    address public immutable treasury;

    struct DailyPack {
        bytes32 commitment;
        uint256 commitDay;
        uint256 commitBlock;
    }

    uint256 private _nextTokenId = 1;
    mapping(uint256 tokenId => Card card) private _cards;
    mapping(address player => bool claimed) public starterClaimed;
    mapping(address player => DailyPack pack) private _pendingDaily;
    mapping(address player => uint256 day) public lastDailyDay;
    mapping(address player => uint256 streak) public dailyStreak;
    mapping(address player => Team team) private _teams;
    mapping(bytes32 nameHash => address owner) public teamNameOwner;
    mapping(address player => PremiumPack pack) private _pendingPremium;
    mapping(address player => uint256 nonce) public premiumNonce;
    mapping(uint256 tokenId => Listing listing) public listings;
    mapping(address seller => uint256 amount) public proceeds;
    uint256[] private _listingTokenIds;
    uint256 public packRevenue;

    uint8 internal constant BATTLE_ROUNDS = 10;
    uint8 internal constant FORMATION_BALANCED = 0;
    uint8 internal constant FORMATION_ATTACK = 1;
    mapping(address player => GhostTeam ghost) private _ghostTeams;
    address[] private _ghostOwners;
    Battle[] private _battles;
    mapping(address player => uint256 battleIdPlusOne) private _pendingBattle;
    mapping(address player => uint256 nonce) public battleNonce;
    mapping(address player => BattleRecord record) private _battleRecords;
    /// @notice Soulbound battle points: earned by winning, spent upgrading
    /// player levels. No transfer/approve function exists, so points can
    /// never be sold, moved or wagered. Losing costs nothing and earns 0.
    mapping(address player => uint256 points) private _points;
    mapping(address player => PointsDay earned) private _pointsDay;
    mapping(bytes32 pairHash => uint256 day) private _pairPointsDay;
    mapping(uint256 tokenId => uint8 level) private _cardLevels;
    uint256 internal constant WIN_POINTS = 10;
    uint256 internal constant DRAW_POINTS = 3;
    uint256 internal constant DAILY_POINTS_CAP = 30;

    error StarterPackAlreadyClaimed();
    error Soulbound();
    error StarterPackRequired();
    error EmptyCommitment();
    error DailyPackAlreadyCommittedToday();
    error NoPendingDailyPack();
    error RevealTooEarly();
    error RevealWindowExpired();
    error BadSecret();
    error InvalidPlayerTemplate(uint8 templateId);
    error InvalidCoachTemplate(uint8 templateId);
    error TeamAlreadyCreated(); error TeamNameTaken(); error InvalidTeamName(); error InvalidLogo();
    error InvalidPackType(); error WrongPackPrice(); error PremiumPackPending(); error NoPendingPremiumPack();
    error NotPremium(); error NotTokenOwner(); error InvalidPrice(); error ListingNotActive(); error WrongPrice();
    error NothingToWithdraw(); error TransferFailed(); error OnlyTreasury();
    error InvalidFormation(); error DuplicateToken(); error WrongPosition(uint8 slot);
    error PremiumCardNotAllowed();
    error NotPlayerCard(); error NotCoachCard(); error NoGhostTeam();
    error CannotBattleSelf(); error BattlePending(); error NoBattle();
    error BattleNotPending(); error NotChallenger(); error BattleNotExpired();
    error ResultMismatch(uint8 challengerGoals, uint8 defenderGoals);
    error InsufficientPoints(uint256 have, uint256 need);
    error MaxLevelReached();

    event StarterPackClaimed(address indexed player, uint256 firstTokenId, uint256 count);
    event DailyPackCommitted(address indexed player, uint256 day, uint256 commitBlock);
    event DailyPackRevealed(
        address indexed player, uint256 day, uint256 tokenId, uint8 rarity, uint256 streak
    );
    event TeamCreated(address indexed player, string name, uint8 logoId);
    event PremiumPackCommitted(address indexed player, uint8 packType, uint256 nonce, uint256 commitBlock);
    event PremiumPackRevealed(address indexed player, uint8 packType, uint256 tokenId, uint8 rarity);
    event PremiumListed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event PremiumSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price);
    event PremiumListingCancelled(uint256 indexed tokenId, address indexed seller);
    event GhostTeamSaved(address indexed owner, bytes32 snapshotHash, uint8 formation, uint256 version);
    event BattleStarted(
        uint256 indexed battleId, address indexed challenger, address indexed defender,
        uint256 commitBlock, bytes32 challengerHash, bytes32 defenderHash
    );
    event BattleRevealed(
        uint256 indexed battleId, bytes32 seed, uint8 challengerGoals, uint8 defenderGoals, uint8 winner
    );
    event BattleForfeited(uint256 indexed battleId, address indexed challenger, address indexed defender);
    event PointsAwarded(address indexed player, uint256 amount, uint256 balance);
    event PlayerUpgraded(address indexed player, uint256 indexed tokenId, uint8 level, uint256 cost);
    event CardMinted(
        address indexed to,
        uint256 indexed tokenId,
        uint8 kind,
        uint8 templateId,
        uint8 rarity
    );

    constructor() ERC721("Tavern FC Cards", "TFC") { treasury = msg.sender; }

    /// @notice Returns the catalog rarity for a player template (0 through 11).
    function playerTemplateRarity(uint8 templateId) public pure returns (uint8) {
        if (templateId >= 14) revert InvalidPlayerTemplate(templateId);
        if (templateId < 6) return RARITY_COMMON;
        if (templateId < 9) return RARITY_RARE;
        if (templateId < 11 || templateId == 12) return RARITY_EPIC;
        return RARITY_LEGENDARY;
    }

    /// @notice Returns the catalog rarity for a coach template (0 through 3).
    function coachTemplateRarity(uint8 templateId) public pure returns (uint8) {
        if (templateId >= 6) revert InvalidCoachTemplate(templateId);
        if (templateId < 2) return RARITY_COMMON;
        if (templateId < 4) return RARITY_RARE;
        if (templateId == 4) return RARITY_EPIC;
        return RARITY_LEGENDARY;
    }

    /// @notice Claims the same six players (template ids 0-5: 2 FW, 2 MF, 1 DF, 1 GK in the frontend catalog) and two coaches once per calling wallet.
    /// @dev Uses _mint intentionally: contract wallets need not implement a receiver.
    function claimStarterPack() external {
        if (starterClaimed[msg.sender]) revert StarterPackAlreadyClaimed();
        starterClaimed[msg.sender] = true;

        uint256 firstTokenId = _nextTokenId;
        for (uint8 templateId = 0; templateId < STARTER_PLAYER_COUNT; ++templateId) {
            _mintCard(msg.sender, KIND_PLAYER, templateId);
        }
        for (uint8 templateId = 0; templateId < STARTER_COACH_COUNT; ++templateId) {
            _mintCard(msg.sender, KIND_COACH, templateId);
        }

        emit StarterPackClaimed(
            msg.sender, firstTokenId, uint256(STARTER_PLAYER_COUNT) + STARTER_COACH_COUNT
        );
    }



    function createTeam(string calldata name, uint8 logoId) external {
        if (_teams[msg.sender].exists) revert TeamAlreadyCreated();
        if (logoId >= LOGO_COUNT) revert InvalidLogo();
        bytes memory b = bytes(name);
        if (b.length < 3 || b.length > 20) revert InvalidTeamName();
        bytes memory norm = new bytes(b.length);
        for (uint256 i=0;i<b.length;i++) {
            bytes1 c=b[i];
            bool upper=c>="A"&&c<="Z"; bool lower=c>="a"&&c<="z"; bool digit=c>="0"&&c<="9"; bool space=c==" ";
            if (!upper&&!lower&&!digit&&!space) revert InvalidTeamName();
            if (space && (i==0||i==b.length-1||b[i-1]==" ")) revert InvalidTeamName();
            norm[i]=upper?bytes1(uint8(c)+32):c;
        }
        bytes32 h=keccak256(norm);
        if (teamNameOwner[h]!=address(0)) revert TeamNameTaken();
        teamNameOwner[h]=msg.sender;
        _teams[msg.sender]=Team({name:name,logoId:logoId,exists:true});
        emit TeamCreated(msg.sender,name,logoId);
    }
    function teamOf(address player) external view returns (string memory name,uint8 logoId,bool exists) {
        Team memory t=_teams[player]; return (t.name,t.logoId,t.exists);
    }
    function premiumCommitment(address player,bytes32 secret,uint8 packType,uint256 nonce) internal pure returns(bytes32){
        return keccak256(abi.encode(player,secret,packType,nonce));
    }
    function commitPremiumPack(uint8 packType,bytes32 commitment) external payable {
        if (packType>2) revert InvalidPackType();
        if (commitment==bytes32(0)) revert EmptyCommitment();
        if (msg.value!=PREMIUM_PACK_PRICE) revert WrongPackPrice();
        PremiumPack storage p=_pendingPremium[msg.sender];
        if (p.commitment!=bytes32(0) && block.number<=p.commitBlock+REVEAL_WINDOW_BLOCKS) revert PremiumPackPending();
        packRevenue+=msg.value;
        uint256 nonce=premiumNonce[msg.sender]++;
        _pendingPremium[msg.sender]=PremiumPack(commitment,packType,block.number,nonce);
        emit PremiumPackCommitted(msg.sender,packType,nonce,block.number);
    }
    function premiumState(address player) external view returns(bool pending,uint8 packType,uint256 nonce,uint256 revealDeadlineBlock){
        PremiumPack memory p=_pendingPremium[player];
        return (p.commitment!=bytes32(0),p.packType,p.nonce,p.commitment==bytes32(0)?0:p.commitBlock+REVEAL_WINDOW_BLOCKS);
    }
    function revealPremiumPack(bytes32 secret) external returns(uint256 tokenId){
        PremiumPack memory p=_pendingPremium[msg.sender];
        if(p.commitment==bytes32(0)) revert NoPendingPremiumPack();
        if(block.number<=p.commitBlock+1) revert RevealTooEarly();
        if(block.number>p.commitBlock+REVEAL_WINDOW_BLOCKS) revert RevealWindowExpired();
        if(premiumCommitment(msg.sender,secret,p.packType,p.nonce)!=p.commitment) revert BadSecret();
        delete _pendingPremium[msg.sender];
        bytes32 entropy=keccak256(abi.encode(secret,blockhash(p.commitBlock+1),msg.sender,p.packType,p.nonce));
        uint256 roll=uint256(entropy)%100; uint256 pick=(uint256(entropy)>>8);
        uint8 rarity=roll<60?0:roll<88?1:roll<98?2:3;
        uint8 kind=p.packType==PACK_COACH?KIND_COACH:KIND_PLAYER; uint8 templateId;
        if(p.packType==PACK_PLAYER){
            if(rarity==0) templateId=uint8(pick%5); else if(rarity==1) templateId=6+uint8(pick%2);
            else if(rarity==2) templateId=9+uint8(pick%2); else templateId=13;
        } else if(p.packType==PACK_GK){
            templateId=rarity==0?5:rarity==1?8:rarity==2?12:11;
        } else {
            if(rarity==0) templateId=uint8(pick%2); else if(rarity==1) templateId=2+uint8(pick%2);
            else templateId=rarity==2?4:5;
        }
        tokenId=_mintCard(msg.sender,kind,templateId,true);
        emit PremiumPackRevealed(msg.sender,p.packType,tokenId,rarity);
    }
    function listPremium(uint256 tokenId,uint256 price) external {
        if(price==0) revert InvalidPrice();
        if(ownerOf(tokenId)!=msg.sender) revert NotTokenOwner();
        if(!_cards[tokenId].premium) revert NotPremium();
        if(listings[tokenId].active) revert ListingNotActive();
        listings[tokenId]=Listing(msg.sender,price,true);
        _listingTokenIds.push(tokenId);
        _transfer(msg.sender,address(this),tokenId);
        emit PremiumListed(tokenId,msg.sender,price);
    }
    function cancelListing(uint256 tokenId) external {
        Listing memory l=listings[tokenId];
        if(!l.active||l.seller!=msg.sender) revert ListingNotActive();
        delete listings[tokenId];
        _transfer(address(this),msg.sender,tokenId);
        emit PremiumListingCancelled(tokenId,msg.sender);
    }
    function buyPremium(uint256 tokenId) external payable {
        Listing memory l=listings[tokenId];
        if(!l.active) revert ListingNotActive();
        if(msg.value!=l.price) revert WrongPrice();
        delete listings[tokenId];
        proceeds[l.seller]+=msg.value;
        _transfer(address(this),msg.sender,tokenId);
        emit PremiumSold(tokenId,l.seller,msg.sender,l.price);
    }
    function withdrawProceeds() external {
        uint256 amount=proceeds[msg.sender];
        if(amount==0) revert NothingToWithdraw();
        proceeds[msg.sender]=0;
        (bool ok,)=payable(msg.sender).call{value:amount}("");
        if(!ok) revert TransferFailed();
    }
    function withdrawTreasury() external {
        if(msg.sender!=treasury) revert OnlyTreasury();
        uint256 reserved=packRevenue;
        packRevenue=0;
        if(reserved==0) revert NothingToWithdraw();
        (bool ok,)=payable(treasury).call{value:reserved}("");
        if(!ok) revert TransferFailed();
    }
    function activeListings() external view returns(uint256[] memory tokenIds,address[] memory sellers,uint256[] memory prices){
        uint256 n=0;
        for(uint256 i=0;i<_listingTokenIds.length;i++) if(listings[_listingTokenIds[i]].active) n++;
        tokenIds=new uint256[](n); sellers=new address[](n); prices=new uint256[](n); uint256 j=0;
        for(uint256 i=0;i<_listingTokenIds.length;i++){uint256 id=_listingTokenIds[i]; Listing memory l=listings[id]; if(l.active){tokenIds[j]=id;sellers[j]=l.seller;prices[j]=l.price;j++;}}
    }

    // ------------------------------------------------------------------
    // Async PvC ghost-team battles (v4)
    //
    // A player saves a ghost snapshot of a legal five + coach. Anyone with a
    // saved ghost can challenge another saved ghost while its owner is
    // offline. The challenger commits a secret hash at start; the battle seed
    // mixes that secret with the hash of the block AFTER the commit block, so
    // the outcome cannot be ground offline before committing. Both snapshots
    // are copied into the battle at start and cannot change afterwards.
    //
    // Anti-cheat: the final score is a deterministic function of the seed and
    // the locked snapshot template stats (base stats + onchain levels;
    // offchain coach XP never counts). revealBattle recomputes that score onchain and reverts if
    // the claimed score differs, so a fake result cannot be recorded. The
    // round-by-round playback is offchain but replayable by anyone from the
    // revealed seed + locked snapshots. Abandoning a battle is not a free
    // re-roll: after the reveal window it can be expired as a forfeit loss,
    // and only one battle may be pending per challenger. No stakes; winner earns soulbound points.
    // ------------------------------------------------------------------

    /// @notice Position code of a player template: 0 GK, 1 DEF, 2 MID, 3 FWD.
    /// Mirrors src/game/data/players.ts (templates 0-13).
    function playerPosition(uint8 templateId) public pure returns (uint8) {
        if (templateId >= 14) revert InvalidPlayerTemplate(templateId);
        // 0,1 FWD; 2,3 MID; 4 DEF; 5 GK; 6 FWD; 7 MID; 8 GK; 9 FWD; 10 MID; 11,12 GK; 13 FWD
        bytes memory table = hex"0303020201000302000302000003";
        return uint8(table[templateId]);
    }

    /// @notice Base attributes (spd, sho, pas, def, phy) of a player template.
    /// Mirrors `base` in src/game/data/players.ts; battle scoring uses these
    /// constants only, never offchain XP/level growth.
    function playerBaseStats(uint8 templateId)
        public
        pure
        returns (uint8 spd, uint8 sho, uint8 pas, uint8 def, uint8 phy)
    {
        if (templateId >= 14) revert InvalidPlayerTemplate(templateId);
        bytes memory table =
            hex"443e301c2d4a37321926322d40343e362a442e30281e2e42401e1a323e464e483a1e303e374e32342c22344c4a4c543c203a483e5438363c3a465c583422425448585a4c2a40";
        uint256 o = uint256(templateId) * 5;
        return (uint8(table[o]), uint8(table[o + 1]), uint8(table[o + 2]), uint8(table[o + 3]), uint8(table[o + 4]));
    }

    /// @notice Coach battle info: style (0 Counter, 1 Wall, 2 Possession,
    /// 3 Press) and a flat power rating by template. Mirrors coaches.ts order.
    function coachBattleInfo(uint8 templateId) public pure returns (uint8 style, uint8 power) {
        if (templateId >= 6) revert InvalidCoachTemplate(templateId);
        bytes memory styles = hex"000102030203";
        bytes memory powers = hex"34343e3e4854"; // 52,52,62,62,72,84
        return (uint8(styles[templateId]), uint8(powers[templateId]));
    }

    /// @notice Save (or replace) your ghost team. Slots must be exactly
    /// [GK, DEF, MID, MID, FWD], all owned by you, no duplicates. Free
    /// soulbound cards only: premium collectibles revert (players + coach),
    /// so money can never buy Arena strength.
    function saveGhostTeam(uint256[5] calldata playerTokenIds, uint256 coachTokenId, uint8 formation) external {
        if (formation > FORMATION_ATTACK) revert InvalidFormation();
        uint8[5] memory templates;
        uint8[5] memory levels;
        for (uint256 i = 0; i < 5; ++i) {
            uint256 tokenId = playerTokenIds[i];
            if (tokenId == coachTokenId) revert DuplicateToken();
            for (uint256 j = 0; j < i; ++j) {
                if (playerTokenIds[j] == tokenId) revert DuplicateToken();
            }
            if (ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
            Card memory card = _cards[tokenId];
            if (card.kind != KIND_PLAYER) revert NotPlayerCard();
            if (card.premium) revert PremiumCardNotAllowed();
            // Slot order GK, DEF, MID, MID, FWD == position codes 0,1,2,2,3.
            uint8 want = i < 2 ? uint8(i) : (i < 4 ? 2 : 3);
            if (playerPosition(card.templateId) != want) revert WrongPosition(uint8(i));
            templates[i] = card.templateId;
            levels[i] = cardLevelOf(tokenId);
        }
        if (ownerOf(coachTokenId) != msg.sender) revert NotTokenOwner();
        Card memory coach = _cards[coachTokenId];
        if (coach.kind != KIND_COACH) revert NotCoachCard();
        if (coach.premium) revert PremiumCardNotAllowed();

        GhostTeam storage ghost = _ghostTeams[msg.sender];
        if (!ghost.exists) _ghostOwners.push(msg.sender);
        uint256 version = ghost.version + 1;
        bytes32 snapshotHash = keccak256(
            abi.encode(msg.sender, playerTokenIds, coachTokenId, templates, levels, coach.templateId, formation, version)
        );
        ghost.owner = msg.sender;
        ghost.playerTokenIds = playerTokenIds;
        ghost.coachTokenId = coachTokenId;
        ghost.playerTemplates = templates;
        ghost.playerLevels = levels;
        ghost.coachTemplate = coach.templateId;
        ghost.formation = formation;
        ghost.snapshotHash = snapshotHash;
        ghost.version = version;
        ghost.updatedBlock = block.number;
        ghost.exists = true;
        emit GhostTeamSaved(msg.sender, snapshotHash, formation, version);
    }

    function ghostTeamOf(address player) external view returns (GhostTeam memory) {
        return _ghostTeams[player];
    }

    function ghostCount() external view returns (uint256) {
        return _ghostOwners.length;
    }

    function ghostTeams(uint256 offset, uint256 limit) external view returns (GhostTeam[] memory teams) {
        uint256 total = _ghostOwners.length;
        if (offset >= total) return new GhostTeam[](0);
        uint256 n = total - offset;
        if (n > limit) n = limit;
        teams = new GhostTeam[](n);
        for (uint256 i = 0; i < n; ++i) teams[i] = _ghostTeams[_ghostOwners[offset + i]];
    }

    /// @notice Commitment the frontend must submit to start a battle:
    /// keccak256(abi.encode(challenger, secret, defender, nonce)).
    function battleCommitment(address challenger, bytes32 secret, address defender, uint256 nonce)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(challenger, secret, defender, nonce));
    }

    /// @notice Start a battle against a saved ghost team, locking both
    /// snapshots and your secret commitment. One pending battle per
    /// challenger; an expired pending battle is forfeited first.
    function startBattle(address defender, bytes32 commitment) external returns (uint256 battleId) {
        if (defender == msg.sender) revert CannotBattleSelf();
        if (commitment == bytes32(0)) revert EmptyCommitment();
        GhostTeam memory mine = _ghostTeams[msg.sender];
        GhostTeam memory theirs = _ghostTeams[defender];
        if (!mine.exists || !theirs.exists) revert NoGhostTeam();
        uint256 pendingPlusOne = _pendingBattle[msg.sender];
        if (pendingPlusOne != 0) {
            Battle storage pending = _battles[pendingPlusOne - 1];
            if (pending.state == 0) {
                if (block.number <= pending.commitBlock + REVEAL_WINDOW_BLOCKS) revert BattlePending();
                _forfeit(pendingPlusOne - 1);
            }
        }
        uint256 nonce = battleNonce[msg.sender]++;
        battleId = _battles.length;
        _battles.push(
            Battle({
                challenger: msg.sender,
                defender: defender,
                commitment: commitment,
                commitBlock: block.number,
                nonce: nonce,
                challengerTemplates: mine.playerTemplates,
                challengerLevels: mine.playerLevels,
                challengerCoach: mine.coachTemplate,
                challengerFormation: mine.formation,
                challengerHash: mine.snapshotHash,
                defenderTemplates: theirs.playerTemplates,
                defenderLevels: theirs.playerLevels,
                defenderCoach: theirs.coachTemplate,
                defenderFormation: theirs.formation,
                defenderHash: theirs.snapshotHash,
                state: 0,
                seed: bytes32(0),
                challengerGoals: 0,
                defenderGoals: 0,
                winner: 0
            })
        );
        _pendingBattle[msg.sender] = battleId + 1;
        emit BattleStarted(battleId, msg.sender, defender, block.number, mine.snapshotHash, theirs.snapshotHash);
    }

    /// @notice Reveal your secret and record the result. The contract derives
    /// the seed (secret + hash of the block after commit + locked snapshot
    /// hashes) and recomputes the score from locked template stats; a claimed
    /// score that does not match reverts with ResultMismatch.
    function revealBattle(
        uint256 battleId,
        bytes32 secret,
        uint8 claimedChallengerGoals,
        uint8 claimedDefenderGoals
    ) external returns (uint8 challengerGoals, uint8 defenderGoals, uint8 winner) {
        if (battleId >= _battles.length) revert NoBattle();
        Battle storage battle = _battles[battleId];
        if (battle.state != 0) revert BattleNotPending();
        if (msg.sender != battle.challenger) revert NotChallenger();
        if (block.number <= battle.commitBlock + 1) revert RevealTooEarly();
        if (block.number > battle.commitBlock + REVEAL_WINDOW_BLOCKS) revert RevealWindowExpired();
        if (battleCommitment(msg.sender, secret, battle.defender, battle.nonce) != battle.commitment) {
            revert BadSecret();
        }
        bytes32 seed = keccak256(
            abi.encode(secret, blockhash(battle.commitBlock + 1), battleId, battle.challengerHash, battle.defenderHash)
        );
        (challengerGoals, defenderGoals) = computeBattleScore(
            seed,
            battle.challengerTemplates, battle.challengerLevels,
            battle.challengerCoach,
            battle.challengerFormation,
            battle.defenderTemplates, battle.defenderLevels,
            battle.defenderCoach,
            battle.defenderFormation
        );
        if (claimedChallengerGoals != challengerGoals || claimedDefenderGoals != defenderGoals) {
            revert ResultMismatch(challengerGoals, defenderGoals);
        }
        winner = challengerGoals > defenderGoals ? 1 : (defenderGoals > challengerGoals ? 2 : 0);
        battle.state = 1;
        battle.seed = seed;
        battle.challengerGoals = challengerGoals;
        battle.defenderGoals = defenderGoals;
        battle.winner = winner;
        if (_pendingBattle[msg.sender] == battleId + 1) delete _pendingBattle[msg.sender];
        _recordResult(battle.challenger, battle.defender, winner);
        _awardBattlePoints(battle.challenger, battle.defender, winner);
        emit BattleRevealed(battleId, seed, challengerGoals, defenderGoals, winner);
    }

    /// @notice Expire an unrevealed battle after its window: challenger
    /// forfeits (loss), defender is credited the win. Anyone may call.
    function expireBattle(uint256 battleId) external {
        if (battleId >= _battles.length) revert NoBattle();
        Battle storage battle = _battles[battleId];
        if (battle.state != 0) revert BattleNotPending();
        if (block.number <= battle.commitBlock + REVEAL_WINDOW_BLOCKS) revert BattleNotExpired();
        _forfeit(battleId);
    }

    function battleOf(uint256 battleId) external view returns (Battle memory) {
        if (battleId >= _battles.length) revert NoBattle();
        return _battles[battleId];
    }


    function pendingBattleOf(address player) external view returns (bool exists, uint256 battleId) {
        uint256 plusOne = _pendingBattle[player];
        if (plusOne == 0 || _battles[plusOne - 1].state != 0) return (false, 0);
        return (true, plusOne - 1);
    }

    function battleRecordOf(address player)
        external
        view
        returns (uint256 wins, uint256 losses, uint256 draws)
    {
        BattleRecord memory r = _battleRecords[player];
        return (r.wins, r.losses, r.draws);
    }

    /// @notice Soulbound points balance. Points cannot be transferred,
    /// approved, sold or wagered; the only sink is upgradePlayer.
    function pointsOf(address player) external view returns (uint256) {
        return _points[player];
    }

    /// @notice Onchain level of a player card (1 for a fresh card).
    function cardLevelOf(uint256 tokenId) public view returns (uint8) {
        uint8 level = _cardLevels[tokenId];
        return level == 0 ? 1 : level;
    }

    function maxLevelOf(uint8 rarity) internal pure returns (uint8) {
        return rarity == 0 ? 10 : rarity == 1 ? 15 : rarity == 2 ? 20 : 25;
    }

    /// @notice Points cost to raise a card from its current level (0 = maxed).
    function upgradeCost(uint256 tokenId) public view returns (uint256) {
        Card memory card = _cards[tokenId];
        uint8 level = cardLevelOf(tokenId);
        if (card.kind != KIND_PLAYER || card.premium || level >= maxLevelOf(card.rarity)) return 0;
        return 10 * uint256(level);
    }

    /// @notice Spend soulbound points to raise one of your free player cards
    /// by one level. Premium collectibles revert: Arena progression can
    /// never be converted into tradable value. Re-save your ghost team
    /// afterwards so battles use the new level.
    function upgradePlayer(uint256 tokenId) external {
        if (ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        Card memory card = _cards[tokenId];
        if (card.kind != KIND_PLAYER) revert NotPlayerCard();
        if (card.premium) revert PremiumCardNotAllowed();
        uint8 level = cardLevelOf(tokenId);
        if (level >= maxLevelOf(card.rarity)) revert MaxLevelReached();
        uint256 cost = 10 * uint256(level);
        if (_points[msg.sender] < cost) revert InsufficientPoints(_points[msg.sender], cost);
        _points[msg.sender] -= cost;
        _cardLevels[tokenId] = level + 1;
        emit PlayerUpgraded(msg.sender, tokenId, level + 1, cost);
    }

    /// @dev Win = WIN_POINTS, draw = DRAW_POINTS each, loss = 0 and the loser
    /// pays nothing (no stake exists). Anti-farm: the same pair can only earn
    /// points once per UTC day, and each player caps at DAILY_POINTS_CAP/day.
    /// Forfeits award no points, so abandoning with an alt cannot pay a ghost.
    function _awardBattlePoints(address challenger, address defender, uint8 winner) private {
        uint256 day = currentDay();
        bytes32 pair = keccak256(abi.encode(challenger, defender));
        if (_pairPointsDay[pair] == day + 1) return;
        _pairPointsDay[pair] = day + 1;
        if (winner == 0) {
            _awardPoints(challenger, DRAW_POINTS, day);
            _awardPoints(defender, DRAW_POINTS, day);
        } else if (winner == 1) {
            _awardPoints(challenger, WIN_POINTS, day);
        } else {
            _awardPoints(defender, WIN_POINTS, day);
        }
    }

    function _awardPoints(address player, uint256 amount, uint256 day) private {
        PointsDay storage earned = _pointsDay[player];
        if (earned.day != day + 1) {
            earned.day = day + 1;
            earned.earned = 0;
        }
        if (earned.earned >= DAILY_POINTS_CAP) return;
        uint256 room = DAILY_POINTS_CAP - earned.earned;
        if (amount > room) amount = room;
        earned.earned += amount;
        _points[player] += amount;
        emit PointsAwarded(player, amount, _points[player]);
    }

    /// @notice Deterministic battle score: BATTLE_ROUNDS chances per side.
    /// Pure and mirrored exactly by src/game/battle.ts for playback/replay.
    /// Templates are slot-ordered [GK, DEF, MID, MID, FWD].
    function computeBattleScore(
        bytes32 seed,
        uint8[5] memory home,
        uint8[5] memory homeLevels,
        uint8 homeCoach,
        uint8 homeFormation,
        uint8[5] memory away,
        uint8[5] memory awayLevels,
        uint8 awayCoach,
        uint8 awayFormation
    ) public pure returns (uint8 homeGoals, uint8 awayGoals) {
        (uint256 homeThreshold, uint256 awayThreshold) = _battleThresholds(
            home, homeLevels, homeCoach, homeFormation, away, awayLevels, awayCoach, awayFormation
        );
        for (uint256 round = 0; round < BATTLE_ROUNDS; ++round) {
            uint256 word = uint256(keccak256(abi.encode(seed, round)));
            if (word % 1000 < homeThreshold) ++homeGoals;
            if ((word >> 128) % 1000 < awayThreshold) ++awayGoals;
        }
    }

    function _battleThresholds(
        uint8[5] memory home,
        uint8[5] memory homeLevels,
        uint8 homeCoach,
        uint8 homeFormation,
        uint8[5] memory away,
        uint8[5] memory awayLevels,
        uint8 awayCoach,
        uint8 awayFormation
    ) private pure returns (uint256 homeThreshold, uint256 awayThreshold) {
        homeThreshold =
            _sideThreshold(home, homeLevels, homeCoach, homeFormation, away, awayLevels, awayCoach, awayFormation);
        awayThreshold =
            _sideThreshold(away, awayLevels, awayCoach, awayFormation, home, homeLevels, homeCoach, homeFormation);
    }

    function _sideThreshold(
        uint8[5] memory own,
        uint8[5] memory ownLevels,
        uint8 ownCoach,
        uint8 ownFormation,
        uint8[5] memory opp,
        uint8[5] memory oppLevels,
        uint8 oppCoach,
        uint8 oppFormation
    ) private pure returns (uint256) {
        (uint256 ownAtk,, uint256 ownCtl) = _teamScores(own, ownLevels, ownCoach);
        (, uint256 oppDef, uint256 oppCtl) = _teamScores(opp, oppLevels, oppCoach);
        (uint8 ownStyle,) = coachBattleInfo(ownCoach);
        (uint8 oppStyle,) = coachBattleInfo(oppCoach);
        return _goalThreshold(
            ownAtk, oppDef, int256(ownCtl) - int256(oppCtl),
            _styleBeats(ownStyle, oppStyle), ownFormation, oppFormation
        );
    }

    /// @dev One effective stat: base + level bonus (+1 per level above 1,
    /// capped at +10 and at 99). Index: 0 spd, 1 sho, 2 pas, 3 def, 4 phy.
    function _stat(uint8 templateId, uint8 level, uint256 idx) private pure returns (uint256) {
        (uint8 spd, uint8 sho, uint8 pas, uint8 def, uint8 phy) = playerBaseStats(templateId);
        uint256 base = idx == 0 ? spd : idx == 1 ? sho : idx == 2 ? pas : idx == 3 ? def : phy;
        uint256 bonus = level > 1 ? uint256(level - 1) : 0;
        if (bonus > 10) bonus = 10;
        uint256 v = base + bonus;
        return v > 99 ? 99 : v;
    }

    function _teamScores(uint8[5] memory t, uint8[5] memory lv, uint8 coachTemplate)
        private
        pure
        returns (uint256 attack, uint256 defense, uint256 control)
    {
        // Slots: 0 GK, 1 DEF, 2 MID, 3 MID, 4 FWD.
        attack = 3 * _stat(t[4], lv[4], 1) + 2 * _stat(t[4], lv[4], 0) + _stat(t[2], lv[2], 1)
            + _stat(t[3], lv[3], 1) + _stat(t[2], lv[2], 2) + _stat(t[3], lv[3], 2) + _stat(t[1], lv[1], 2);
        defense = 3 * _stat(t[0], lv[0], 3) + 2 * _stat(t[0], lv[0], 4) + 2 * _stat(t[1], lv[1], 3)
            + _stat(t[1], lv[1], 4) + _stat(t[2], lv[2], 3) + _stat(t[3], lv[3], 3);
        (, uint8 coachPower) = coachBattleInfo(coachTemplate);
        control = 2 * (_stat(t[2], lv[2], 2) + _stat(t[3], lv[3], 2)) + _stat(t[1], lv[1], 2)
            + _stat(t[0], lv[0], 2) + _stat(t[4], lv[4], 2) + 2 * uint256(coachPower);
    }

    /// @dev Per-mille goal chance for one round, clamped to [40, 450].
    function _goalThreshold(
        uint256 attack,
        uint256 defense,
        int256 controlDiff,
        bool coachEdge,
        uint8 ownFormation,
        uint8 oppFormation
    ) private pure returns (uint256) {
        int256 t = 180 + (int256(attack) - int256(defense)) / 3 + controlDiff / 20;
        if (coachEdge) t += 30;
        t += ownFormation == FORMATION_ATTACK ? int256(25) : int256(10);
        t += oppFormation == FORMATION_ATTACK ? int256(20) : -int256(10);
        if (t < 40) return 40;
        if (t > 450) return 450;
        return uint256(t);
    }

    /// @dev Coach style cycle: Press > Possession > Wall > Counter > Press.
    function _styleBeats(uint8 style, uint8 vs) private pure returns (bool) {
        return (style == 3 && vs == 2) || (style == 2 && vs == 1) || (style == 1 && vs == 0)
            || (style == 0 && vs == 3);
    }

    function _recordResult(address challenger, address defender, uint8 winner) private {
        if (winner == 0) {
            _battleRecords[challenger].draws++;
            _battleRecords[defender].draws++;
        } else if (winner == 1) {
            _battleRecords[challenger].wins++;
            _battleRecords[defender].losses++;
        } else {
            _battleRecords[challenger].losses++;
            _battleRecords[defender].wins++;
        }
    }

    function _forfeit(uint256 battleId) private {
        Battle storage battle = _battles[battleId];
        battle.state = 2;
        battle.winner = 2;
        if (_pendingBattle[battle.challenger] == battleId + 1) delete _pendingBattle[battle.challenger];
        _recordResult(battle.challenger, battle.defender, 2);
        emit BattleForfeited(battleId, battle.challenger, battle.defender);
    }

    /// @notice Current UTC day index used for the daily pack.
    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice Commitment the frontend must submit for a secret:
    /// keccak256(abi.encode(player, secret, day)).
    function dailyCommitment(address player, bytes32 secret, uint256 day)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(player, secret, day));
    }

    /// @notice Step 1 of the free daily pack. One commit per wallet per UTC
    /// day, starter pack required. An expired unrevealed pack is forfeited.
    function commitDailyPack(bytes32 commitment) external {
        if (!starterClaimed[msg.sender]) revert StarterPackRequired();
        if (commitment == bytes32(0)) revert EmptyCommitment();
        uint256 day = currentDay();
        DailyPack storage pending = _pendingDaily[msg.sender];
        if (pending.commitment != bytes32(0)) {
            bool sameDay = pending.commitDay == day;
            bool expired = block.number > pending.commitBlock + REVEAL_WINDOW_BLOCKS;
            if (sameDay || !expired) revert DailyPackAlreadyCommittedToday();
            // expired pack from an earlier day: forfeited, no re-roll of it
        }
        if (lastDailyDay[msg.sender] == day) revert DailyPackAlreadyCommittedToday();
        _pendingDaily[msg.sender] =
            DailyPack({commitment: commitment, commitDay: day, commitBlock: block.number});
        emit DailyPackCommitted(msg.sender, day, block.number);
    }

    /// @notice Step 2: reveal the secret. Mints one soulbound player card at
    /// the fixed odds; every 7th consecutive day also mints a Rare coach.
    function revealDailyPack(bytes32 secret) external returns (uint256 tokenId) {
        DailyPack memory pending = _pendingDaily[msg.sender];
        if (pending.commitment == bytes32(0)) revert NoPendingDailyPack();
        if (block.number <= pending.commitBlock + 1) revert RevealTooEarly();
        if (block.number > pending.commitBlock + REVEAL_WINDOW_BLOCKS) {
            revert RevealWindowExpired();
        }
        if (dailyCommitment(msg.sender, secret, pending.commitDay) != pending.commitment) {
            revert BadSecret();
        }
        delete _pendingDaily[msg.sender];

        bytes32 entropy = keccak256(
            abi.encode(secret, blockhash(pending.commitBlock + 1), msg.sender, pending.commitDay)
        );
        uint256 roll = uint256(entropy) % 100;
        uint8 rarity;
        uint8 templateId;
        if (roll < ODDS_COMMON) {
            rarity = RARITY_COMMON;
            templateId = uint8((uint256(entropy) >> 8) % 6);
        } else if (roll < ODDS_COMMON + ODDS_RARE) {
            rarity = RARITY_RARE;
            templateId = 6 + uint8((uint256(entropy) >> 8) % 3);
        } else if (roll < ODDS_COMMON + ODDS_RARE + ODDS_EPIC) {
            rarity = RARITY_EPIC;
            templateId = 9 + uint8((uint256(entropy) >> 8) % 2);
        } else {
            rarity = RARITY_LEGENDARY;
            templateId = 11;
        }
        tokenId = _mintCard(msg.sender, KIND_PLAYER, templateId);

        uint256 streak = lastDailyDay[msg.sender] + 1 == pending.commitDay
            ? dailyStreak[msg.sender] + 1
            : 1;
        dailyStreak[msg.sender] = streak;
        lastDailyDay[msg.sender] = pending.commitDay;
        if (streak % 7 == 0) {
            uint8 coachId = 2 + uint8((uint256(entropy) >> 16) % 2);
            _mintCard(msg.sender, KIND_COACH, coachId);
        }
        emit DailyPackRevealed(msg.sender, pending.commitDay, tokenId, rarity, streak);
    }

    /// @notice Daily pack state for the UI.
    function dailyState(address player)
        external
        view
        returns (
            bool pending,
            uint256 commitDay,
            uint256 revealDeadlineBlock,
            uint256 lastDay,
            uint256 streak,
            bool canCommitToday
        )
    {
        DailyPack memory p = _pendingDaily[player];
        pending = p.commitment != bytes32(0);
        commitDay = p.commitDay;
        revealDeadlineBlock = pending ? p.commitBlock + REVEAL_WINDOW_BLOCKS : 0;
        lastDay = lastDailyDay[player];
        streak = dailyStreak[player];
        canCommitToday = starterClaimed[player] && lastDay != currentDay()
            && (!pending || (commitDay != currentDay() && block.number > revealDeadlineBlock));
    }

    /// @notice Returns the immutable-at-mint record of an existing token.
    function cardOf(uint256 tokenId) public view returns (Card memory) {
        _requireOwned(tokenId);
        return _cards[tokenId];
    }

    function hasClaimedStarterPack(address player) external view returns (bool) {
        return starterClaimed[player];
    }

    /// @notice Returns all cards currently owned by owner in enumeration order.
    /// @dev Enumeration order can change following transfers.
    function cardsOfOwner(address owner)
        external
        view
        returns (uint256[] memory tokenIds, Card[] memory cards, uint8[] memory levels)
    {
        uint256 count = balanceOf(owner);
        tokenIds = new uint256[](count);
        cards = new Card[](count);
        levels = new uint8[](count);
        for (uint256 i = 0; i < count; ++i) {
            uint256 tokenId = tokenOfOwnerByIndex(owner, i);
            tokenIds[i] = tokenId;
            cards[i] = _cards[tokenId];
            levels[i] = cardLevelOf(tokenId);
        }
    }

    /// @notice Compact onchain metadata (no external URLs).
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        Card memory card = cardOf(tokenId);
        return string.concat(
            'data:application/json;utf8,{"name":"Tavern FC Card #',
            Strings.toString(tokenId),
            '","attributes":[{"trait_type":"Template","value":',
            Strings.toString(uint256(card.templateId)),
            '},{"trait_type":"Rarity","value":',
            Strings.toString(uint256(card.rarity)),
            '},{"trait_type":"Level","value":',
            Strings.toString(uint256(cardLevelOf(tokenId))),
            '}]}'
        );
    }

    /// @dev Private; rarity is derived from the template catalog internally,
    /// never supplied by a caller. Records are never updated.
    function _mintCard(address to, uint8 kind, uint8 templateId) private returns (uint256) { return _mintCard(to,kind,templateId,false); }
    function _mintCard(address to, uint8 kind, uint8 templateId, bool premium) private returns (uint256) {
        uint8 rarity = kind == KIND_PLAYER
            ? playerTemplateRarity(templateId)
            : coachTemplateRarity(templateId);
        uint256 tokenId = _nextTokenId;
        _nextTokenId = tokenId + 1;
        _cards[tokenId] = Card({kind: kind, templateId: templateId, rarity: rarity, premium: premium});
        _mint(to, tokenId);
        emit CardMinted(to, tokenId, kind, templateId, rarity);
        return tokenId;
    }


    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721, ERC721Enumerable)
        returns (address)
    {
        address from = _ownerOf(tokenId);
        // Free cards soulbound; premium NFTs tradable/marketplace escrow.
        if (from != address(0) && to != address(0) && !_cards[tokenId].premium) revert Soulbound();
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value)
        internal
        override(ERC721, ERC721Enumerable)
    {
        super._increaseBalance(account, value);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721Enumerable)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
