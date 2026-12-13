# Tavern FC: Arc Edition

> Built with Arc Studio - money-powered apps in minutes

Project memory for future agents and humans.

## What This App Does

5v5 auto-battle (1 GK, 1 DF, 2 MF, 1 FW + coach) football card game with a medieval tavern look. Cards (14 players, 6 coaches): free starter/daily are SOULBOUND and are the ONLY cards fielded in team/Arena (contract reverts premium player+coach in saveGhostTeam and premium in upgradePlayer since v6); premium Player/GK/Coach packs are optional extra collectible/tradable NFTs, never Arena-usable; unique team name/logo onchain; premium-only 0%-fee marketplace on Arc Testnet; starter pack (6 Common players + 2 Common coaches) once per wallet, plus a free daily commit-reveal pack (odds 60/28/10/2, day-7 streak Rare coach). Coach XP, team selection and coach tactics are offchain (browser localStorage) until saved as a ghost snapshot. v4 adds async PvC ghost-team battles: onchain frozen snapshot (legal GK/DEF/MID/MID/FWD + coach), opponent enumeration from contract state, commit-reveal seed (secret + future blockhash), snapshots locked at battle start, and revealBattle recomputes the deterministic 10-round score onchain from base template stats — fake claimed scores revert. Playback is a TS replay mirror (`src/game/battle.ts`, vector-locked to the contract in tests). Abandoned battles forfeit after the reveal window (no points); one pending per challenger; no stakes. Win = 10 soulbound points, draw = 3 each, loss = 0/pays nothing; points (no transfer function) upgrade onchain player levels (cost 10×level, +1/stat/level cap +10 in scoring, levels locked in ghost/battle snapshots); same-pair once/day + 30/day cap. Coach XP never counts. A labeled demo mode exists for users without a wallet.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS, framer-motion
- Web3: wagmi v2, viem v2, ConnectKit (injected + WalletConnect/Reown via VITE_WALLETCONNECT_PROJECT_ID)
- Contracts: Solidity 0.8.28 + Foundry. Source `contracts/TavernFCCards.sol`, tests `contracts/test/*.t.sol`.
- Chain: Arc Testnet (5042002). Never mainnet.

## Deployed contracts (Arc Testnet)

- Current v6 contract:
  `0x0a0741e57d6059d88a01141bab77e065136638c8` (public fallback in
  `src/lib/contract.ts`; `VITE_TAVERN_CARDS_ADDRESS` can override). Deploy tx
  `0x89269874f739403f00b3887b9172afc09419bc9665a56baac72190b374e8da15`. Fresh contract — v5 state does not carry over.
  House ghosts seeded at deploy: deployer "Tavern Ghosts" + throwaway
  "Practice Ghosts" (0xe51230B91c3FF81998c5Bd1aABd281F6b9D6EDE7). The v5 contract
  (`0x3a67bea89b998b83ddd6667eee13f8c6859bf9a0`), the v4 contract
  (`0xB78577f18037DA495eD793881C097fDad4438104`), the v3 contract
  (`0xe9F11287E72584fEb9Ff6fFD399c4Cb7472d606D`) and the old Arc Studio
  prototype must not be pointed at by the UI.
- Contract size: via_ir + optimizer_runs=1 required; v6 runtime 24,454 bytes
  (122 bytes under the 24,576 EIP-170 limit; ODDS_*/PACK_* constants
  internalized to fit the premium checks). Adding code needs trimming.

## Key Files

- `src/game/types.ts`, `balance.ts`, `data/players.ts`, `data/coaches.ts`: game data and ALL balance numbers.
- `src/game/engine/simulate.ts`: pure seeded match simulation. `src/game/progression.ts`, `rewards.ts`: levels and XP.
- `src/state/GameContext.tsx`: app state (mode, roster, progress, navigation). `src/state/storage.ts`: localStorage.
- `src/hooks/useRoster.ts`, `useStarterClaim.ts`: onchain reads and the claim transaction.
- `src/lib/contract.ts`: ABI subset and addresses. `src/game/battle.ts`: battle score mirror. `src/components/GhostArena.tsx`: ghost save/opponents/playback/record UI. `scripts/deploy-v6.ts`: deploy+seed+live premium-revert/battle/points check.
- `tests/game.test.ts` (`bun run test:game`), `scripts/balance-sim.ts` (`bun run balance`).

## Rules for this project

- Rarity and base attributes are constants. Progression only stores XP per card; attributes derive from base + level. AI/code must never alter rarity or base stats.
- Contract template ids and rarities must mirror `src/game/data/*` (players 0-5 Common, 6-8 Rare, 9-10 Epic, 11 Legendary, 12 Epic GK, 13 Legendary FW; coaches 0-1 Common, 2-3 Rare, 4 Epic, 5 Legendary).
- Never present offchain or demo data as onchain. Keep the prototype-status panel accurate.
- Keep contract behavior in sync with UI copy: free soulbound core (only fielded cards) vs premium optional collectible/tradable extra (never team/Arena, disabled in Team Builder, contract-rejected in ghost/upgrade), team name rules, premium price/odds 60/28/10/2 commit-reveal, no re-roll, marketplace premium-only.

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not. A bearer claim secret goes only in the `#fragment` appended to the share link and is read from `location.hash` on load.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it.
- Navigate inside the app with relative links.
