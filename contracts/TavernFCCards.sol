// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title Tavern FC Cards
/// @notice Arc Testnet prototype. Every card is soulbound (non-transferable):
/// free cards can never be sold or moved to another wallet, which removes the
/// resale value of multi-wallet farming. XP, levels, and battles are offchain.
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
    }

    uint8 public constant KIND_PLAYER = 0;
    uint8 public constant KIND_COACH = 1;

    uint8 public constant RARITY_COMMON = 0;
    uint8 public constant RARITY_RARE = 1;
    uint8 public constant RARITY_EPIC = 2;
    uint8 public constant RARITY_LEGENDARY = 3;

    uint8 public constant STARTER_PLAYER_COUNT = 6;
    uint8 public constant STARTER_COACH_COUNT = 2;

    uint8 public constant ODDS_COMMON = 60;
    uint8 public constant ODDS_RARE = 28;
    uint8 public constant ODDS_EPIC = 10;
    uint8 public constant ODDS_LEGENDARY = 2;
    /// @notice Reveal must land within this many blocks of the commit block
    /// (blockhash is only available for the last 256 blocks).
    uint256 public constant REVEAL_WINDOW_BLOCKS = 250;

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

    event StarterPackClaimed(address indexed player, uint256 firstTokenId, uint256 count);
    event DailyPackCommitted(address indexed player, uint256 day, uint256 commitBlock);
    event DailyPackRevealed(
        address indexed player, uint256 day, uint256 tokenId, uint8 rarity, uint256 streak
    );
    event CardMinted(
        address indexed to,
        uint256 indexed tokenId,
        uint8 kind,
        uint8 templateId,
        uint8 rarity
    );

    constructor() ERC721("Tavern FC Cards", "TFC") {}

    /// @notice Returns the catalog rarity for a player template (0 through 11).
    function playerTemplateRarity(uint8 templateId) public pure returns (uint8) {
        if (templateId >= 12) revert InvalidPlayerTemplate(templateId);
        if (templateId < 6) return RARITY_COMMON;
        if (templateId < 9) return RARITY_RARE;
        if (templateId < 11) return RARITY_EPIC;
        return RARITY_LEGENDARY;
    }

    /// @notice Returns the catalog rarity for a coach template (0 through 3).
    function coachTemplateRarity(uint8 templateId) public pure returns (uint8) {
        if (templateId >= 4) revert InvalidCoachTemplate(templateId);
        if (templateId < 2) return RARITY_COMMON;
        return RARITY_RARE;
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


    /// @notice Current UTC day index used for the daily pack.
    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice Commitment the frontend must submit for a secret:
    /// keccak256(abi.encode(player, secret, day)).
    function dailyCommitment(address player, bytes32 secret, uint256 day)
        public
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
        returns (uint256[] memory tokenIds, Card[] memory cards)
    {
        uint256 count = balanceOf(owner);
        tokenIds = new uint256[](count);
        cards = new Card[](count);
        for (uint256 i = 0; i < count; ++i) {
            uint256 tokenId = tokenOfOwnerByIndex(owner, i);
            tokenIds[i] = tokenId;
            cards[i] = _cards[tokenId];
        }
    }

    /// @notice Fully onchain metadata, with no image or external resource URLs.
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        Card memory card = cardOf(tokenId);
        string memory kindName = card.kind == KIND_PLAYER ? "Player" : "Coach";
        bytes memory json = abi.encodePacked(
            '{"name":"Tavern FC ',
            kindName,
            ' Card #',
            Strings.toString(tokenId),
            '","description":"A Tavern FC testnet prototype card. ',
            'XP, levels, and battles are offchain and not stored here.",',
            '"attributes":[{"trait_type":"Kind","value":"',
            kindName,
            '"},{"trait_type":"Template","value":"',
            Strings.toString(uint256(card.templateId)),
            '"},{"trait_type":"Rarity","value":"',
            _rarityName(card.rarity),
            '"}]}'
        );
        return string.concat("data:application/json;base64,", Base64.encode(json));
    }

    /// @dev Private; rarity is derived from the template catalog internally,
    /// never supplied by a caller. Records are never updated.
    function _mintCard(address to, uint8 kind, uint8 templateId) private returns (uint256) {
        uint8 rarity = kind == KIND_PLAYER
            ? playerTemplateRarity(templateId)
            : coachTemplateRarity(templateId);
        uint256 tokenId = _nextTokenId;
        _nextTokenId = tokenId + 1;
        _cards[tokenId] = Card({kind: kind, templateId: templateId, rarity: rarity});
        _mint(to, tokenId);
        emit CardMinted(to, tokenId, kind, templateId, rarity);
        return tokenId;
    }

    function _rarityName(uint8 rarity) private pure returns (string memory) {
        if (rarity == RARITY_COMMON) return "Common";
        if (rarity == RARITY_RARE) return "Rare";
        if (rarity == RARITY_EPIC) return "Epic";
        return "Legendary";
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721, ERC721Enumerable)
        returns (address)
    {
        address from = _ownerOf(tokenId);
        // Soulbound: minting (from == 0) is the only allowed movement.
        if (from != address(0) && to != address(0)) revert Soulbound();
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
