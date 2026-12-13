import { Home, Library, Shield, ShoppingBag, Swords, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useGame, type View } from '@/state/GameContext'
import { cn } from '@/lib/cn'
import { HeaderTeamFaucet, WalletButton } from './WalletButton'

const NAV: { view: View; label: string; icon: typeof Home }[] = [
  { view: 'home', label: 'Home', icon: Home },
  { view: 'collection', label: 'Collection', icon: Library },
  { view: 'team', label: 'Team', icon: Users },
  { view: 'arena', label: 'Arena', icon: Swords },
  { view: 'marketplace', label: 'Marketplace', icon: ShoppingBag },
]

export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={cn('flex items-center justify-center rounded-lg border border-gold/60 bg-gradient-to-b from-bark to-coal', size === 'lg' ? 'h-12 w-12' : 'h-9 w-9')}>
        <Shield className="text-gold-hi" size={size === 'lg' ? 26 : 19} />
      </div>
      <div className={cn('leading-none', size === 'md' && 'hidden min-[560px]:block')}>
        <div className={cn('gold-text font-display font-black tracking-[0.14em]', size === 'lg' ? 'text-3xl' : 'text-xl')}>TAVERN FC</div>
        <div className="mt-1 font-display text-[10px] font-bold tracking-[0.3em] text-parchment/60">ARC EDITION</div>
      </div>
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { view, navigate, mode } = useGame()
  const active: View = view === 'starter' ? 'home' : view === 'results' ? 'arena' : view
  return (
    <div className="tavern-bg min-h-dvh pb-24">
      <header className="sticky top-0 z-30 border-b border-gold/20 bg-coal/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => navigate('home')} aria-label="Tavern FC home" className="min-h-[44px] shrink-0">
              <Logo />
            </button>
            <div className="flex min-w-0 items-center gap-1.5">
              {mode === 'wallet' ? <><HeaderTeamFaucet /><WalletButton /></> : <span className="shrink-0 rounded-lg border border-ember/50 px-3 py-2 text-xs font-bold text-ember">DEMO</span>}
            </div>
          </div>
          <nav aria-label="Main" className="no-scrollbar -mx-1 flex min-w-0 gap-1 overflow-x-auto scroll-smooth px-1 py-0.5 [touch-action:pan-x_pan-y]">
            {NAV.map(({ view: v, label, icon: Icon }) => (
              <button
                key={v}
                type="button"
                onClick={() => navigate(v)}
                aria-current={active === v ? 'page' : undefined}
                className={cn(
                  'flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-3 font-display text-[13px] font-bold tracking-wider transition-colors',
                  active === v ? 'bg-gold/15 text-gold-hi shadow-[inset_0_-2px_0_#f0d078]' : 'text-parchment/70 hover:bg-white/5 hover:text-cream',
                )}
              >
                <Icon size={16} aria-hidden />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pb-8 text-xs text-parchment/55">
        <span>Masked-bandit Robin Hood rules: fair for ordinary people, and the tavern takes nothing.</span>
        <span className="order-3 w-full text-[11px] text-parchment/45 sm:order-none sm:w-auto">
          {mode === 'demo'
            ? 'Demo mode: local practice cards on this device, not onchain.'
            : 'Arc Testnet: test assets only, no real funds. XP, levels and matches are offchain.'}
        </span>
        <span className="flex gap-4">
          <a className="underline-offset-2 hover:text-gold-hi hover:underline" href="https://github.com/Beny25/tavern-fc-arc" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a className="underline-offset-2 hover:text-gold-hi hover:underline" href="https://x.com/alidepok1" target="_blank" rel="noopener noreferrer">X (Twitter)</a>
        </span>
      </footer>
    </div>
  )
}
