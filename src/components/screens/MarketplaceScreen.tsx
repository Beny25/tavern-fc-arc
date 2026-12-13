import { Suspense, lazy } from 'react'
import { ShoppingBag, Wallet } from 'lucide-react'
import { useAccount } from 'wagmi'
import { openWallet } from '@/components/layout/LazyConnectKit'
import { useGame } from '@/state/GameContext'

const V3Panels = lazy(() => import('@/components/V3Panels').then(m => ({ default: m.V3Panels })))

export function MarketplaceScreen() {
  const { mode, setMode } = useGame()
  const { isConnected } = useAccount()

  if (mode === 'demo') {
    return (
      <section className="panel mx-auto max-w-xl p-6 text-center sm:p-8">
        <ShoppingBag className="mx-auto text-gold-hi" size={34} aria-hidden />
        <h1 className="mt-3 font-display text-2xl font-black text-cream">Premium Marketplace</h1>
        <p className="mt-2 text-parchment/75">Demo cards are local practice cards, so they cannot be bought or sold. Switch to wallet mode for the onchain premium marketplace. Premium cards are collectible/tradable extras, not usable in the Arena.</p>
        <button type="button" className="btn-gold mt-5 min-h-[48px] rounded-xl px-6" onClick={() => setMode('wallet')}>Back to wallet mode</button>
      </section>
    )
  }

  if (!isConnected) {
    return (
      <section className="panel mx-auto max-w-xl p-6 text-center sm:p-8">
        <ShoppingBag className="mx-auto text-gold-hi" size={34} aria-hidden />
        <h1 className="mt-3 font-display text-2xl font-black text-cream">Premium Marketplace</h1>
        <p className="mt-2 text-parchment/75">Connect your wallet on Arc Testnet to browse premium collectible NFT listings (tradable extras, not usable in the Arena). Free soulbound cards cannot be listed; tavern fee 0%.</p>
        <button type="button" className="btn-gold mt-5 flex min-h-[48px] items-center gap-2 rounded-xl px-6 mx-auto" onClick={openWallet}><Wallet size={17} /> Connect Wallet</button>
      </section>
    )
  }

  return (
    <Suspense fallback={<div className="panel p-6 text-center text-parchment/70">Loading marketplace…</div>}>
      <V3Panels section="marketplace" />
    </Suspense>
  )
}
