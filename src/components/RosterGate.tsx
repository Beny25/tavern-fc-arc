import { useModal } from 'connectkit'
import { Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAccount } from 'wagmi'
import { CARDS_ADDRESS, CHAIN_NAME } from '@/lib/contract'
import { useGame } from '@/state/GameContext'
import { EmptyState, ErrorNote, Spinner } from './ui/bits'

/** Shared loading / not-connected / error states for every screen that needs the card roster. */
export function RosterGate({ children }: { children: ReactNode }) {
  const { mode, roster } = useGame()
  const { isConnected } = useAccount()
  const { setOpen } = useModal()
  if (mode === 'demo') return <>{children}</>

  if (!isConnected) {
    return (
      <EmptyState
        icon={<Wallet size={34} />} title="Connect your wallet"
        body={`Your cards are test NFTs on ${CHAIN_NAME}. Connect a wallet to see them, or try demo mode from the home screen.`}
        action={<button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => setOpen(true)}>CONNECT WALLET</button>}
      />
    )
  }
  if (!CARDS_ADDRESS) return <ErrorNote>The cards contract address is not configured (VITE_TAVERN_CARDS_ADDRESS).</ErrorNote>
  if (roster.status === 'loading' || roster.status === 'idle') {
    return <div className="flex items-center justify-center gap-3 py-24 text-parchment/70"><Spinner className="h-6 w-6" /> Reading your cards from {CHAIN_NAME}...</div>
  }
  if (roster.status === 'error') {
    return (
      <div className="mx-auto max-w-lg space-y-3">
        <ErrorNote>Could not read your cards from {CHAIN_NAME}. Check your connection and retry.</ErrorNote>
        <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-5 text-sm" onClick={() => void roster.refetch()}>Retry</button>
      </div>
    )
  }
  return <>{children}</>
}
