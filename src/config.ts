/**
 * wagmi configuration — Arc Testnet only (chain 5042002), never mainnet.
 * Connectors: injected browser wallet + WalletConnect (Reown) so mobile
 * users in Chrome can pick OKX / MetaMask app from the wallet picker.
 * The picker lists wagmi connectors directly (Browser Wallet first) — no
 * lazy third-party modal that can hide the injected option.
 * WalletConnect uses the public Reown project id below by default (same
 * public id as GenLayer Tavern FC); VITE_WALLETCONNECT_PROJECT_ID overrides
 * it. The site's domain must be in that Reown project's allowed domains.
 */
import { createStorage, http, createConfig } from 'wagmi'
import { arcTestnet } from './lib/arcChain'
import { injected, walletConnect } from 'wagmi/connectors'
import { ARC_RPC_URL } from './lib/contract'

// Public Reown project id (not a secret), shared with GenLayer Tavern FC.
const DEFAULT_WC_PROJECT_ID = '5194488ab401df6dd9c95f1e360d29b4'
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || DEFAULT_WC_PROJECT_ID
export const WALLET_CONNECT_ENABLED = Boolean(projectId)

export const config = createConfig({
  chains: [arcTestnet],
  pollingInterval: 15_000,
  storage: createStorage({ storage: typeof window !== 'undefined' ? window.localStorage : undefined, key: 'tavernfc.wagmi' }),
  connectors: [
    injected(),
    ...(projectId
      ? [
          walletConnect({
            projectId,
            showQrModal: true,
            metadata: {
              name: 'Tavern FC — Arc Edition',
              description: 'Cartoon football card game on Arc Testnet. Free soulbound daily pack.',
              url: typeof window !== 'undefined' ? window.location.origin : 'https://github.com/Beny25/tavern-fc-arc',
              icons: [],
            },
          }),
        ]
      : []),
  ],
  transports: { [arcTestnet.id]: http(ARC_RPC_URL) },
})
