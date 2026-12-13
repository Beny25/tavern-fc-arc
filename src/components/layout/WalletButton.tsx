import { LazyConnectKit } from './LazyConnectKit'
import { AlertTriangle, Droplets } from 'lucide-react'
import { useAccount, useSwitchChain } from 'wagmi'
import { TeamIdentity } from '@/components/TeamIdentity'
import { ARC_CHAIN_ID, CHAIN_NAME } from '@/lib/contract'

/** Wallet/connect only — sits compact at the top-right of the header. */
export function WalletButton() {
  const { chainId, isConnected } = useAccount()
  const { switchChain, isPending } = useSwitchChain()
  const wrong = isConnected && chainId !== ARC_CHAIN_ID
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {wrong && (
        <button
          type="button"
          onClick={() => switchChain({ chainId: ARC_CHAIN_ID })}
          disabled={isPending}
          title={`Switch to ${CHAIN_NAME}`}
          aria-label={`Switch to ${CHAIN_NAME}`}
          className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs"
        >
          <AlertTriangle size={14} className="text-ember" />
          <span className="hidden md:inline">{isPending ? 'Switching...' : `Switch to ${CHAIN_NAME}`}</span>
        </button>
      )}
      <LazyConnectKit />
    </div>
  )
}

/** Team chip + faucet — tidy pair on the nav row, under the wallet. */
export function TeamFaucet() {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <TeamIdentity />
      <a
        href="https://faucet.circle.com"
        target="_blank"
        rel="noopener noreferrer"
        className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs"
        aria-label="Get Arc Testnet USDC from the official Circle faucet"
      >
        <Droplets size={14} className="text-gold-hi" />
        <span className="hidden min-[420px]:inline">Get testnet faucet</span>
        <span className="min-[420px]:hidden">Faucet</span>
      </a>
    </div>
  )
}
