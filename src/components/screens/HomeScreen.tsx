import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { openWallet } from '@/components/layout/LazyConnectKit'
import { Play, Trophy } from 'lucide-react'
import { useAccount } from 'wagmi'
import { PrototypeStatus } from '@/components/PrototypeStatus'
const DailyPackPanel = lazy(() => import('@/components/DailyPackPanel').then(m => ({ default: m.DailyPackPanel })))
const V3Panels = lazy(() => import('@/components/V3Panels').then(m => ({ default: m.V3Panels })))
import { Spinner } from '@/components/ui/bits'
import { useMyTeam } from '@/state/useMyTeam'
import { useGame } from '@/state/GameContext'
import { CARDS_ADDRESS } from '@/lib/contract'

function LazyOnVisible({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || show) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShow(true); io.disconnect() } }, { rootMargin: '240px' })
    io.observe(el)
    return () => io.disconnect()
  }, [show])
  return <div ref={ref}>{show ? <Suspense fallback={null}>{children}</Suspense> : null}</div>
}

export function HomeScreen() {
  const { mode, setMode, roster, navigate, progress, manager, resetDemo } = useGame()
  const { isConnected } = useAccount()
  const { complete } = useMyTeam()
  const needsWallet = mode === 'wallet' && !isConnected
  const loading = mode === 'wallet' && isConnected && (roster.status === 'loading' || roster.status === 'idle')
  const rec = progress.record
  const games = rec.wins + rec.draws + rec.losses

  const next = needsWallet
    ? { label: 'Connect wallet', hint: 'Connect a wallet on Arc Testnet to claim your starter pack.', go: () => openWallet() }
    : !roster.claimed
      ? { label: 'Claim starter pack', hint: 'You start with 6 Common players (incl. a GK) and 2 coaches.', go: () => navigate('starter') }
      : !complete
        ? { label: 'Build your team', hint: 'Pick 5 players (GK, DF, 2 MF, FW), a coach and a formation.', go: () => navigate('team') }
        : { label: 'To the arena', hint: 'Your team is ready for a match.', go: () => navigate('arena') }

  return (
    <div className="space-y-8">
      <section className="panel relative overflow-hidden">
        <h1 className="sr-only">Tavern FC Arc Edition — Cartoon bandits. Collectible cards. Five-a-side glory.</h1>
        <picture>
          <source media="(max-width: 640px)" srcSet="/hero-banner-mobile.webp" />
          <img src="/hero-banner.webp" alt="Tavern FC Arc Edition masked bandit footballer" width={1600} height={762} fetchPriority="high" decoding="async" className="block aspect-[2.1] w-full object-cover object-center" />
        </picture>
        <div className="grid items-center gap-5 p-5 sm:p-7 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={next.go} disabled={loading || (roster.status === 'no-contract' && mode === 'wallet')} className="btn-gold flex min-h-[56px] items-center gap-3 rounded-xl px-9 text-xl">
                {loading ? <Spinner className="h-[22px] w-[22px]" /> : <Play size={22} fill="currentColor" />} PLAY
              </button>
              <div className="text-sm text-parchment/75">
                <div className="font-bold text-gold-hi">{loading ? 'Reading your cards from Arc Testnet...' : next.label}</div>
                <div>{next.hint}</div>
              </div>
            </div>
            {roster.status === 'error' && mode === 'wallet' && <p role="alert" className="mt-3 text-sm text-ember">Could not read your cards from Arc Testnet. Check your connection and refresh.</p>}
            {mode === 'wallet' && !CARDS_ADDRESS && <p role="alert" className="mt-3 text-sm text-ember">The cards contract address is not configured.</p>}
          </div>
          <dl className="grid grid-cols-3 gap-3 lg:w-[390px]">
            <div className="panel-inner p-3"><dt className="text-[11px] font-bold tracking-widest text-parchment/60">LEVEL</dt><dd className="font-display text-2xl font-black text-gold-hi">{manager.level}</dd><div className="mt-1 h-1 overflow-hidden rounded-full bg-black/60"><div className="h-full bg-gold" style={{ width: `${(manager.xpInto / manager.xpNeeded) * 100}%` }} /></div></div>
            <div className="panel-inner p-3"><dt className="text-[11px] font-bold tracking-widest text-parchment/60">RECORD</dt><dd className="font-display text-2xl font-black text-cream">{rec.wins}-{rec.draws}-{rec.losses}</dd><div className="text-[11px] text-parchment/60">W-D-L</div></div>
            <div className="panel-inner p-3"><dt className="text-[11px] font-bold tracking-widest text-parchment/60">GOALS</dt><dd className="font-display text-2xl font-black text-cream">{rec.goalsFor}:{rec.goalsAgainst}</dd><div className="text-[11px] text-parchment/60">{games} played</div></div>
          </dl>
        </div>
      </section>

      <LazyOnVisible><V3Panels section="packs" /></LazyOnVisible>
      <LazyOnVisible><DailyPackPanel /></LazyOnVisible>

      <PrototypeStatus mode={mode} />

      <section className="panel flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm text-parchment/75">
          <Trophy size={16} className="text-gold" />
          {mode === 'wallet'
            ? 'No wallet handy? Try a clearly labeled demo with local practice cards.'
            : 'You are in demo mode. Cards here are local to this device and not onchain.'}
        </div>
        <div className="flex gap-2">
          {mode === 'demo' && (
            <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={() => { if (window.confirm('Reset demo progress on this device?')) resetDemo() }}>
              Reset demo
            </button>
          )}
          <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={() => setMode(mode === 'wallet' ? 'demo' : 'wallet')}>
            {mode === 'wallet' ? 'Try demo mode' : 'Back to wallet mode'}
          </button>
        </div>
      </section>
    </div>
  )
}
