# Tavern FC — Arc Edition

A cartoon bandit football card game on **Arc Testnet** (chain 5042002).
Collect original player and coach cards, build a 5v5 team (1 GK, 1 DF, 2 MF, 1 FW + coach), pick a formation
and a coach style, and watch an automated match against a bot.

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
- **Premium packs**: Player (outfield), GK, and Coach packs mint tradable
  Premium NFT cartoon cards for 0.5 test USDC, same honest 60/28/10/2 odds,
  commit-reveal and no re-roll. Reveal animation runs only after the reveal
  transaction is final onchain.
- **Marketplace**: Premium NFT only, 0% tavern fee, seller proceeds withdrawable.
  Free soulbound cards are rejected by the contract.
- Testnet only; never mainnet. Test assets have no real value.

## Ghost Arena — async PvC battles (v4)

- **Save a ghost team**: a frozen onchain snapshot of your legal five
  (1 GK, 1 DF, 2 MF, 1 FWD in natural slots) + coach + formation. The contract
  validates ownership and positions at save time. One ghost per wallet;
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
  deterministic function of the seed and the locked cards' base stats.
  `revealBattle` recomputes it onchain and reverts if your claimed score
  differs, so a fake result cannot be recorded. Round playback in the UI is a
  replay of the same formula; anyone can replay a battle from its revealed
  seed + locked snapshots.
- **Honest limits**: base stats only — offchain XP/levels never count. A
  snapshot stays as saved until its owner re-saves, even if a premium card in
  it is later sold. No stakes and no rewards; W/L/D record only.

## What is onchain, what is not

- Onchain (Arc Testnet): team name/logo, card ownership, template, rarity, premium flag, starter claim,
  daily/premium pack commit/reveal, streak, marketplace listings/proceeds,
  ghost-team snapshots, battle commitments/seeds, contract-verified battle
  results and W/L/D records.
- Offchain prototype (browser local storage): XP and leveling, team selection
  and coach tactics (until saved as a ghost snapshot), bot practice opponent
  and its simulation, battle round playback (deterministic replay).
  XP is not validated onchain and must never gate rewards.
- Demo mode uses local practice cards, clearly labeled, not onchain.

## Wallet

Injected browser wallets and WalletConnect (Reown) picker for mobile
(OKX / MetaMask app). The app only uses Arc Testnet; if your wallet is on
another network it asks you to switch. Gas is testnet USDC from the Arc faucet.

## Development

Prerequisites: [Bun](https://bun.sh), [Foundry](https://getfoundry.sh) for contracts.

```bash
bun install
cp .env.example .env   # fill public values; see comments in the file
bun run dev
```

Wallet mode uses the public Arc Testnet deployment
[`0xB78577f18037DA495eD793881C097fDad4438104`](https://testnet.arcscan.app/address/0xB78577f18037DA495eD793881C097fDad4438104)
(v4 = v3 team + premium + marketplace, plus ghost-team battles; deploy tx
[`0x4af6f402a343c6c997117438db9be5bf21ae98d49c75db12ea49ed6bd3c2d326`](https://testnet.arcscan.app/tx/0x4af6f402a343c6c997117438db9be5bf21ae98d49c75db12ea49ed6bd3c2d326)).
`VITE_TAVERN_CARDS_ADDRESS` can override it. This is a fresh contract:
v3 cards, team names and listings do **not** carry over — claim the starter
pack and create your team again on v4. Do not point the UI at the v3 or the
older Arc Studio prototype contract.

### Scripts

- `bun run dev` — start the app
- `bun run typecheck` — TypeScript check
- `bun run test:game` — game logic tests
- `bun run balance` — match balance simulation
- `bun run contracts:test` — Foundry contract tests (needs `bun install` first
  for OpenZeppelin; forge-std is vendored in `lib/`)

## Layout

- `contracts/TavernFCCards.sol` — team identity, soulbound free cards, premium NFT packs, marketplace, ghost-team battles
- `src/game/battle.ts` — exact TS mirror of the contract battle score (playback/replay)
- `scripts/deploy-v4.ts` — deploy + seed house ghosts + live battle check (testnet only)
- `contracts/test/` — Foundry tests (claim, cards, daily, invariants)
- `src/game/` — card data, balance, progression, battle engine
- `src/hooks/useDailyPack.ts` — daily commit/reveal flow
- `src/config.ts` — wagmi: Arc Testnet only, injected + WalletConnect
