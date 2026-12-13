# Tavern FC: Arc Edition

> Built with Arc Studio - money-powered apps in minutes

Project memory for future agents and humans.

## What This App Does

5v5 auto-battle (1 GK, 1 DF, 2 MF, 1 FW + coach) football card game with a medieval tavern look. Cards (14 players, 6 coaches): free starter/daily are SOULBOUND, premium Player/GK/Coach packs are tradable NFTs; unique team name/logo onchain; premium-only 0%-fee marketplace on Arc Testnet; starter pack (6 Common players + 2 Common coaches) once per wallet, plus a free daily commit-reveal pack (odds 60/28/10/2, day-7 streak Rare coach). XP, levels, formations, coach tactics and the match simulation are offchain (browser localStorage). A labeled demo mode exists for users without a wallet.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, framer-motion
- Web3: wagmi v2, viem v2, ConnectKit (injected + WalletConnect/Reown via VITE_WALLETCONNECT_PROJECT_ID)
- Contracts: Solidity 0.8.28 + Foundry. Source `contracts/TavernFCCards.sol`, tests `contracts/test/*.t.sol`.
- Chain: Arc Testnet (5042002). Never mainnet.

## Deployed contracts (Arc Testnet)

- Current v3 contract:
  `0xe9F11287E72584fEb9Ff6fFD399c4Cb7472d606D` (public fallback in
  `src/lib/contract.ts`; `VITE_TAVERN_CARDS_ADDRESS` can override). Deploy tx
  `0x78a088890c85f2beeddd8707868eee2626f4c26fda93bfd77d7873983433a81c`.
  The old Arc Studio prototype contract has no daily pack and transferable
  cards — do not point the UI at it.

## Key Files

- `src/game/types.ts`, `balance.ts`, `data/players.ts`, `data/coaches.ts`: game data and ALL balance numbers.
- `src/game/engine/simulate.ts`: pure seeded match simulation. `src/game/progression.ts`, `rewards.ts`: levels and XP.
- `src/state/GameContext.tsx`: app state (mode, roster, progress, navigation). `src/state/storage.ts`: localStorage.
- `src/hooks/useRoster.ts`, `useStarterClaim.ts`: onchain reads and the claim transaction.
- `src/lib/contract.ts`: ABI subset and addresses.
- `tests/game.test.ts` (`bun run test:game`), `scripts/balance-sim.ts` (`bun run balance`).

## Rules for this project

- Rarity and base attributes are constants. Progression only stores XP per card; attributes derive from base + level. AI/code must never alter rarity or base stats.
- Contract template ids and rarities must mirror `src/game/data/*` (players 0-5 Common, 6-8 Rare, 9-10 Epic, 11 Legendary, 12 Epic GK, 13 Legendary FW; coaches 0-1 Common, 2-3 Rare, 4 Epic, 5 Legendary).
- Never present offchain or demo data as onchain. Keep the prototype-status panel accurate.
- Keep contract behavior in sync with UI copy: free soulbound vs premium tradable, team name rules, premium price/odds 60/28/10/2 commit-reveal, no re-roll, marketplace premium-only.

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not. A bearer claim secret goes only in the `#fragment` appended to the share link and is read from `location.hash` on load.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it.
- Navigate inside the app with relative links.
