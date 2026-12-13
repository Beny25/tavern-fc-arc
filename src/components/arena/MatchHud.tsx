import { AnimatePresence, motion } from 'framer-motion'
import { Crosshair, Goal, Hand, Shield, Swords, Timer, Zap } from 'lucide-react'
import type { MatchEvent, MatchResult } from '@/game/engine/types'
import { cn } from '@/lib/cn'

export function Scoreboard({ match, event }: { match: MatchResult; event: MatchEvent | undefined }) {
  const score = event?.score ?? { home: 0, away: 0 }
  const minute = event?.minute ?? 0
  return (
    <div className="panel grid grid-cols-[1fr_auto_1fr] items-center gap-3 p-3 sm:p-4">
      <div className="min-w-0 text-left">
        <div className="truncate font-display text-sm font-extrabold text-gold-hi sm:text-base">{match.home.name}</div>
        <div className="truncate text-xs text-parchment/60">{match.home.coach.style} · {match.home.formation}</div>
      </div>
      <div className="text-center">
        <div className="flex items-center justify-center gap-3 font-display text-4xl font-black tabular-nums text-cream sm:text-5xl">
          <motion.span key={`h${score.home}`} initial={{ scale: 1.5, color: '#f0d078' }} animate={{ scale: 1, color: '#f6ecd2' }}>{score.home}</motion.span>
          <span className="text-parchment/40">:</span>
          <motion.span key={`a${score.away}`} initial={{ scale: 1.5, color: '#f0d078' }} animate={{ scale: 1, color: '#f6ecd2' }}>{score.away}</motion.span>
        </div>
        <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold tracking-widest text-parchment/70">
          <Timer size={12} /> {minute}'
        </div>
      </div>
      <div className="min-w-0 text-right">
        <div className="truncate font-display text-sm font-extrabold text-[#e58a7f] sm:text-base">{match.away.name}</div>
        <div className="truncate text-xs text-parchment/60">{match.away.coach.style} · {match.away.formation}</div>
      </div>
      <div className="col-span-3 h-1 overflow-hidden rounded-full bg-black/60" aria-hidden>
        <div className="h-full bg-gradient-to-r from-gold-dim to-gold-hi transition-[width] duration-500" style={{ width: `${(minute / 90) * 100}%` }} />
      </div>
    </div>
  )
}

const ICON = {
  kickoff: Swords, pass: Zap, intercept: Hand, tackle: Shield, shot: Crosshair, save: Hand, miss: Crosshair, block: Shield, goal: Goal, halftime: Timer, fulltime: Timer,
} as const

export function CommentaryFeed({ events, index }: { events: readonly MatchEvent[]; index: number }) {
  const shown = events.slice(Math.max(0, index - 5), index + 1).reverse()
  return (
    <div className="panel p-3 sm:p-4" aria-live="polite" aria-label="Match commentary">
      <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">COMMENTARY</div>
      {shown.length === 0 && <p className="py-4 text-center text-parchment/60">Players are walking out of the tavern...</p>}
      <ul className="space-y-1.5">
        <AnimatePresence initial={false}>
          {shown.map((e, i) => {
            const Icon = ICON[e.type]
            const home = e.side === 'home'
            return (
              <motion.li
                key={e.id} layout
                initial={{ opacity: 0, x: -16 }} animate={{ opacity: i === 0 ? 1 : 0.7 - i * 0.08, x: 0 }}
                className={cn(
                  'flex items-start gap-2.5 rounded-lg px-2.5 py-1.5',
                  e.type === 'goal' ? 'bg-gold/20 font-bold text-gold-hi' : i === 0 ? 'bg-white/5 text-cream' : 'text-parchment/80',
                )}
              >
                <span className="mt-0.5 w-9 shrink-0 text-right font-mono text-xs text-parchment/60">{e.minute}'</span>
                <Icon size={15} className={cn('mt-1 shrink-0', e.side === null ? 'text-parchment/60' : home ? 'text-gold-hi' : 'text-[#e58a7f]')} aria-hidden />
                <span className={cn(i === 0 ? 'text-base' : 'text-[15px]')}>{e.text}</span>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </div>
  )
}
