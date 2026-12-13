import { ConnectKitButton } from 'connectkit'
import { AlertTriangle, Droplets, Wallet } from 'lucide-react'
import { useAccount, useSwitchChain } from 'wagmi'
import { TeamIdentity } from '@/components/TeamIdentity'
import { ARC_CHAIN_ID, CHAIN_NAME } from '@/lib/contract'

export function WalletButton() {
  const { chainId, isConnected } = useAccount()
  const { switchChain, isPending } = useSwitchChain()
  const wrong = isConnected && chainId !== ARC_CHAIN_ID
  return (
    <div className="flex flex-wrap items-center gap-2">
      <TeamIdentity />
      {wrong && (
        <button
          type="button"
          onClick={() => switchChain({ chainId: ARC_CHAIN_ID })}
          disabled={isPending}
          className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs"
        >
          <AlertTriangle size={14} className="text-ember" />
          {isPending ? 'Switching...' : `Switch to ${CHAIN_NAME}`}
        </button>
      )}
      <a
        href="https://faucet.circle.com"
        target="_blank"
        rel="noopener noreferrer"
        className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs"
        aria-label="Get Arc Testnet USDC from the official Circle faucet"
      >
        <Droplets size={14} className="text-gold-hi" />
        <span className="hidden min-[420px]:inline">Get testnet faucet</span>
        <span className="min-[420px]:hidden">Faucet</span>
      </a>
      <ConnectKitButton.Custom>
        {({ isConnected: connected, show, truncatedAddress, isConnecting }) => (
          <button
            type="button"
            onClick={show}
            className={connected ? 'btn-ghost flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-xs' : 'btn-gold flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-xs'}
          >
            <Wallet size={15} />
            <span className={connected ? 'font-mono text-[12px] font-semibold' : ''}>
              {connected ? truncatedAddress : isConnecting ? 'Connecting...' : 'Connect Wallet'}
            </span>
          </button>
        )}
      </ConnectKitButton.Custom>
    </div>
  )
}
