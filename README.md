# Tavern FC — Arc Edition

A cartoon bandit football card game on **Arc Testnet** (chain 5042002).
Collect original player and coach cards, build a 5v5 team (1 GK, 1 DF, 2 MF, 1 FW + coach), pick a formation
and a coach style, and save it onchain as a ghost team. Then challenge other
players' ghost teams in async battles: commit the battle onchain, watch the
animated offchain replay with English commentary, and confirm the final result
onchain — the contract recomputes the score from the locked seed and team
snapshots, so a fake result reverts.

> Masked-bandit Robin Hood rules: fair for ordinary people, and the tavern takes nothing.

Built by Beny (creative lead) with Marwoto (AI teammate), starting from an
Arc Studio prototype that was then audited and reworked.

- GitHub: https://github.com/Beny25/tavern-fc-arc
- X (Twitter): https://x.com/alidepok1

## Free cards, soulbound by design

- **Starter pack**: 6 Common players (1 GK, 1 DF, 2 MF, 2 FW — enough for a legal five) + 2 Common coaches, once per wallet, free.
- **Free daily pack**: one player card every UTC day, free (testnet gas only).
  Fixed honest odds in the contract: **Common 60% · Rare 28% · Epic 10% ·
  Legendary 2%**. Every 7th consecutive day also mints a Rare coach.
  A broken streak just restarts — no punishment.
- **Soulbound free cards**: starter/daily cards are non-transferable in the
  contract and can never be sold or moved.
  One starter + one daily card per wallet per day is the limit; this is a
  farming limit, not Sybil-proof identity.
- **Commit-reveal**: you commit a hash of a secret, then reveal it. Rarity
  mixes your secret with the hash of the block after your commit — unknown
  when you commit — so nobody can grind a secret offline for a Legendary.
  An unrevealed pack is forfeited; there is no re-roll.
- **Team identity**: first-time unique team name (3–20 letters/numbers/single
  spaces, no symbols) + one of 8 generated logo templates, saved onchain.
- **Premium packs (optional extra)**: Player (outfield), GK, and Coach packs
  mint tradable Premium NFT cartoon **collectibles** for 0.5 test USDC, same
  honest 60/28/10/2 odds, commit-reveal and no re-roll. Reveal animation runs
  only after the reveal transaction is final onchain. Premium cards are
  collectible/tradable extras only: they **cannot be fielded in your team or
  the Arena/ghost team** (the contract reverts them in `saveGhostTeam`, for
  players and coach alike) and soulbound points cannot upgrade them. The free
  soulbound cards are the whole core game — money cannot buy Arena strength.
- **Marketplace**: Premium collectible NFT only, 0% tavern fee, seller proceeds
  withdrawable. Free soulbound cards are rejected by the contract.
- Testnet only; never mainnet. Test assets have no real value.

## How it works

1. **Connect** an injected wallet or WalletConnect (Reown) on mobile. The header
   shows your team name; tap it for address (copy icon), test USDC balance,
   soulbound points and Disconnect. After disconnecting, Connect Wallet shows
   the wallet picker again.
2. **Create your team** (unique name + logo, onchain) and claim the free
   soulbound starter pack. Come back daily for the free daily pack.
3. **Build a legal five** (1 GK, 1 DF, 2 MF, 1 FW + coach) from your free
   soulbound cards and save it as a ghost team snapshot onchain. Premium
   collectibles are shown disabled in the Team Builder and rejected onchain.
4. **Battle a ghost**: choose an opponent ghost → commit onchain → kick off
   the offchain replay with English commentary → confirm the final result
   onchain. The contract recomputes the score; a fake result reverts.
5. **Earn soulbound points**: win = ⭐10, draw = ⭐3 each, loss = 0 and the
   loser pays nothing. There is no stake and no wager — this is not gambling.
   Points have no transfer function: they cannot be sold, moved or bet.
   Anti-farm: the same pair earns points once per UTC day, capped at ⭐30/day
   per player; forfeits award no points. That includes a loss first: if the
   ghost beat you today (ghost +⭐10), a winning rematch against the same
   ghost the same UTC day records the win but awards +⭐0 — challenge a
   different ghost for points, or rematch tomorrow. The result popup shows
   the actual PointsAwarded amount from the transaction receipt.
6. **Upgrade players**: spend points in a player card's detail view to raise
   its onchain level (cost ⭐10 × current level; max level by rarity
   10/15/20/25). Each level adds +1 to every stat in battle scoring
   (cap +10, stats cap 99). Re-save your ghost team so battles use the
   new level.

## Ghost Arena — async PvC battles (v6)

- **Save a ghost team**: a frozen onchain snapshot of your legal five
  (1 GK, 1 DF, 2 MF, 1 FWD in natural slots) + coach + formation. The contract
  validates ownership and positions at save time, and rejects premium cards
  (players and coach): ghost teams are free soulbound cards only. One ghost per wallet;
  re-saving updates it, but battles already started keep their locked copy.
- **Challenge offline opponents**: pick any saved ghost team from the onchain
  opponent list. The defender does not need to be online — this is async PvC
  against a snapshot, not live PvP. Two house ghosts ("Tavern Ghosts" and
  "Practice Ghosts", starter commons) are seeded so the Arena is never empty.
- **Commit-reveal seed**: starting a battle commits a hash of your secret and
  locks both snapshots. The seed mixes your secret with the hash of the block
  *after* your commit — unknown when you commit — so the outcome cannot be
  ground offline. One pending battle per challenger; abandoning it past the
  reveal window records a forfeit loss, not a free re-roll.
- **Contract-verified result**: the score (10 chances per side) is a
  deterministic function of the seed, the locked cards' base stats and their
  locked onchain levels.
  `revealBattle` recomputes it onchain and reverts if your claimed score
  differs, so a fake result cannot be recorded. Round playback in the UI is a
  replay of the same formula; anyone can replay a battle from its revealed
  seed + locked snapshots.
- **Soulbound points, no gambling**: winner ⭐10, draw ⭐3 each, loser 0 and
  pays nothing. Points only upgrade player levels; they cannot be
  transferred, sold or wagered.
- **Honest limits**: base stats + onchain player levels count; offchain coach
  XP never does. Premium collectibles never enter a snapshot. A snapshot
  stays as saved until its owner re-saves.

## What is onchain, what is not

- Onchain (Arc Testnet): team name/logo, card ownership, template, rarity, premium flag, starter claim,
  daily/premium pack commit/reveal, streak, marketplace listings/proceeds,
  ghost-team snapshots (incl. player levels), battle commitments/seeds,
  contract-verified battle results, W/L/D records, soulbound points and
  player levels/upgrades.
- Offchain prototype (browser local storage): coach XP/leveling, team
  selection and coach tactics (until saved as a ghost snapshot), battle round
  playback (deterministic replay) and English commentary.
  Coach XP is not validated onchain and must never gate rewards.
- Demo mode uses local practice cards, clearly labeled, not onchain.

## Wallet

Connect Wallet opens a picker with **Browser Wallet (Injected)** first
(MetaMask / OKX Wallet / Rabby extension in this browser) and
**WalletConnect (QR / mobile app)** for phones. If no extension is
detected, the picker says so and points to WalletConnect instead of
hiding the option. The app only uses Arc Testnet; if your wallet is on
another network it asks you to switch. Gas is testnet USDC from the Arc faucet.

## Development

Prerequisites: [Bun](https://bun.sh), [Foundry](https://getfoundry.sh) for contracts.

```bash
bun install
cp .env.example .env   # fill public values; see comments in the file
bun run dev
```

Wallet mode uses the public Arc Testnet deployment
[`0x0a0741e57d6059d88a01141bab77e065136638c8`](https://testnet.arcscan.app/address/0x0a0741e57d6059d88a01141bab77e065136638c8)
(v6 = v5 ghost battles/points/levels + premium collectibles rejected from
team/Arena/ghost/upgrade, free soulbound core only; deploy tx
[`0x89269874f739403f00b3887b9172afc09419bc9665a56baac72190b374e8da15`](https://testnet.arcscan.app/tx/0x89269874f739403f00b3887b9172afc09419bc9665a56baac72190b374e8da15)).
`VITE_TAVERN_CARDS_ADDRESS` can override it. This is a fresh contract:
v5 cards, team names, listings and points do **not** carry over — claim the starter
pack and create your team again on v6. The UI detects a v5 team read-only and
prefills the same name + logo for one-tap restore; points/record cannot migrate
(v6 has no import function), so future upgrades need a proxy or migration
contract instead of another fresh deploy. Do not point the UI at the v5/v4/v3 or the
older Arc Studio prototype contract.

### Scripts

- `bun run dev` — start the app
- `bun run typecheck` — TypeScript check
- `bun run test:game` — game logic tests
- `bun run balance` — match balance simulation
- `bun run contracts:test` — Foundry contract tests (needs `bun install` first
  for OpenZeppelin; forge-std is vendored in `lib/`)

## Layout

- `contracts/TavernFCCards.sol` — team identity, soulbound free cards (only fielded cards), premium collectible NFT packs, marketplace, ghost-team battles
- `src/game/battle.ts` — exact TS mirror of the contract battle score (playback/replay)
- `scripts/deploy-v6.ts` — deploy + seed house ghosts + live premium-revert and battle/points check (testnet only)
- `contracts/test/` — Foundry tests (claim, cards, daily, invariants)
- `src/game/` — card data, balance, progression, battle engine
- `src/hooks/useDailyPack.ts` — daily commit/reveal flow
- `src/config.ts` — wagmi: Arc Testnet only, injected + WalletConnect
