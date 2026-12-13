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

## What is onchain, what is not

- Onchain (Arc Testnet): team name/logo, card ownership, template, rarity, premium flag, starter claim,
  daily/premium pack commit/reveal, streak, marketplace listings/proceeds.
- Offchain prototype (browser local storage): XP and leveling, team and
  formation, coach tactics, bot opponent, match simulation, match record.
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
[`0xe9F11287E72584fEb9Ff6fFD399c4Cb7472d606D`](https://testnet.arcscan.app/address/0xe9F11287E72584fEb9Ff6fFD399c4Cb7472d606D)
(v3 team + premium + marketplace; deploy tx
[`0x78a088890c85f2beeddd8707868eee2626f4c26fda93bfd77d7873983433a81c`](https://testnet.arcscan.app/tx/0x78a088890c85f2beeddd8707868eee2626f4c26fda93bfd77d7873983433a81c)).
`VITE_TAVERN_CARDS_ADDRESS` can override it. The older Arc Studio prototype
contract does not have the daily pack — do not reuse it.

### Scripts

- `bun run dev` — start the app
- `bun run typecheck` — TypeScript check
- `bun run test:game` — game logic tests
- `bun run balance` — match balance simulation
- `bun run contracts:test` — Foundry contract tests (needs `bun install` first
  for OpenZeppelin; forge-std is vendored in `lib/`)

## Layout

- `contracts/TavernFCCards.sol` — team identity, soulbound free cards, premium NFT packs, marketplace
- `contracts/test/` — Foundry tests (claim, cards, daily, invariants)
- `src/game/` — card data, balance, progression, battle engine
- `src/hooks/useDailyPack.ts` — daily commit/reveal flow
- `src/config.ts` — wagmi: Arc Testnet only, injected + WalletConnect
