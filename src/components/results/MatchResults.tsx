import { motion } from 'framer-motion'
import { ArrowUp, Crown, Frown, Handshake } from 'lucide-react'
import { ATTR_KEYS, ATTR_LABEL } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import type { MatchEvent } from '@/game/engine/types'
import { attributesAtLevel, levelInfo } from '@/game/progression'
import type { CardReward } from '@/game/rewards'
import { cn } from '@/lib/cn'
import { useGame, type FinishedMatch } from '@/state/GameContext'

const OUTCOME = {
  win: { title: 'VICTORY', icon: Crown, tone: 'gold-text' },
  draw: { title: 'DRAW', icon: Handshake, tone: 'text-parchment' },
  loss: { title: 'DEFEAT', icon: Frown, tone: 'text-[#e58a7f]' },
} as const

function StatRow({ label, a, b, suffix = '' }: { label: string; a: number; b: number; suffix?: string }) {
  const total = a + b || 1
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="w-12 font-bold tabular-nums text-gold-hi">{a}{suffix}</span>
        <span className="text-xs font-bold tracking-widest text-parchment/70">{label}</span>
        <span className="w-12 text-right font-bold tabular-nums text-[#e58a7f]">{b}{suffix}</span>
      </div>
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
        <div className="bg-gold" style={{ width: `${(a / total) * 100}%` }} />
        <div className="bg-[#c4473a]" style={{ width: `${(b / total) * 100}%` }} />
      </div>
    </div>
  )
}

const KEY_TYPES = new Set<MatchEvent['type']>(['goal', 'save', 'shot', 'block', 'halftime', 'kickoff', 'fulltime'])

function gains(r: CardReward): string[] {
  if (r.kind !== 'player' || r.levelAfter === r.levelBefore) return []
  const t = getPlayerTemplate(r.templateId)
  if (!t) return []
  const a = attributesAtLevel(t, r.levelBefore)
  const b = attributesAtLevel(t, r.levelAfter)
  return ATTR_KEYS.filter((k) => b[k] > a[k]).map((k) => `${ATTR_LABEL[k]} +${b[k] - a[k]}`)
}

export function MatchResults({ done, onTeam, onAgain }: { done: FinishedMatch; onTeam: () => void; onAgain: () => void }) {
  const { match, rewards } = done
  const { cardById } = useGame()
  const o = OUTCOME[rewards.outcome]
  const Icon = o.icon
  const winner = match.winner === 'draw' ? 'No winner. Honours even.' : `${match[match.winner].name} win`
  const h = match.stats.home
  const a = match.stats.away
  const nameOf = (id?: string) => (id ? (match.players[id]?.name ?? '') : '')
  const performers = Object.entries(match.players)
    .map(([id, s]) => ({ id, s, score: s.goals * 5 + s.assists * 3 + s.saves * 2 + s.tackles }))
    .sort((x, y) => y.score - x.score)
    .slice(0, 3)
  const timeline = match.events.filter((e) => KEY_TYPES.has(e.type))

  return (
    <div className="space-y-6">
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
        className="panel relative overflow-hidden p-6 text-center sm:p-8"
      >
        <Icon className="mx-auto text-gold-hi" size={34} aria-hidden />
        <h1 className={cn('mt-1 font-display text-4xl font-black tracking-[0.2em] sm:text-5xl', o.tone)}>{o.title}</h1>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="truncate text-right font-display font-extrabold text-gold-hi">{match.home.name}</div>
          <div className="font-display text-5xl font-black tabular-nums text-cream">{match.score.home} : {match.score.away}</div>
          <div className="truncate text-left font-display font-extrabold text-[#e58a7f]">{match.away.name}</div>
        </div>
        <p className="mt-2 text-parchment/75">{winner}</p>
      </motion.section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-3 p-5" aria-label="Match statistics">
          <h2 className="font-display text-xs font-extrabold tracking-widest text-gold">MATCH STATISTICS</h2>
          <StatRow label="POSSESSION" a={h.possession} b={a.possession} suffix="%" />
          <StatRow label="SHOTS" a={h.shots} b={a.shots} />
          <StatRow label="ON TARGET" a={h.shotsOnTarget} b={a.shotsOnTarget} />
          <StatRow label="PASSES" a={h.passesCompleted} b={a.passesCompleted} />
          <StatRow label="TACKLES" a={h.tackles} b={a.tackles} />
          <StatRow label="SAVES" a={h.saves} b={a.saves} />
          <div className="pt-2">
            <h3 className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">STAND-OUT PLAYERS</h3>
            <ul className="space-y-1 text-sm">
              {performers.map(({ id, s }) => (
                <li key={id} className="flex items-center justify-between rounded-lg bg-black/30 px-3 py-1.5">
                  <span className={s.side === 'home' ? 'font-bold text-gold-hi' : 'font-bold text-[#e58a7f]'}>{s.name}</span>
                  <span className="text-xs text-parchment/70">{s.goals}G {s.assists}A {s.tackles}T {s.saves}S · stamina {s.finalStamina}%</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="panel p-5" aria-label="Event timeline">
          <h2 className="mb-3 font-display text-xs font-extrabold tracking-widest text-gold">EVENT TIMELINE</h2>
          <ol className="max-h-[430px] space-y-1 overflow-y-auto pr-1">
            {timeline.map((e) => (
              <li key={e.id} className={cn('flex gap-3 rounded-md px-2 py-1 text-sm', e.type === 'goal' ? 'bg-gold/15 font-bold text-gold-hi' : 'text-parchment/80')}>
                <span className="w-9 shrink-0 text-right font-mono text-xs text-parchment/60">{e.minute}'</span>
                <span>{e.type === 'shot' ? `${nameOf(e.actorId)} shoots.` : e.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="panel p-5" aria-label="XP rewards">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xs font-extrabold tracking-widest text-gold">XP EARNED (SAVED IN THIS BROWSER, OFFCHAIN)</h2>
          <div className="text-sm text-parchment/80">
            Manager XP <b className="text-gold-hi">+{rewards.managerXp}</b>
            {done.managerLevelAfter > done.managerLevelBefore && <span className="ml-2 font-bold text-moss">Manager level {done.managerLevelAfter}!</span>}
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rewards.rewards.map((r) => {
            const card = cardById.get(r.instanceId)
            const name = r.kind === 'player' ? getPlayerTemplate(r.templateId)?.name : getCoachTemplate(r.templateId)?.name
            const info = levelInfo(r.xpAfter, r.rarity)
            const up = r.levelAfter > r.levelBefore
            const g = gains(r)
            return (
              <li key={r.instanceId} className={cn('panel-inner p-3', up && 'border-gold-hi/70')}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold text-cream">{name}</span>
                  <span className="font-display text-sm font-extrabold text-gold-hi">+{r.xpGained}</span>
                </div>
                <div className="text-[11px] uppercase tracking-wider text-parchment/55">{r.kind} · {card?.rarity ?? r.rarity}</div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/60">
                  <motion.div className="h-full bg-gradient-to-r from-gold-dim to-gold-hi" initial={{ width: 0 }} animate={{ width: info.maxed ? '100%' : `${(info.xpInto / info.xpNeeded) * 100}%` }} transition={{ duration: 0.9, delay: 0.3 }} />
                </div>
                <div className="mt-1 text-xs text-parchment/70">Level {r.levelAfter}{info.maxed ? ' (max)' : ` · ${info.xpInto}/${info.xpNeeded} XP`}</div>
                {up && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold text-moss">
                    <span className="flex items-center gap-0.5"><ArrowUp size={12} /> Level {r.levelBefore} to {r.levelAfter}</span>
                    {g.map((x) => <span key={x} className="rounded bg-moss/20 px-1.5">{x}</span>)}
                    {r.kind === 'coach' && <span className="rounded bg-moss/20 px-1.5">Tactics stronger</span>}
                  </div>
                )}
                <div className="mt-1 text-[11px] text-parchment/50">{r.parts.map((p) => `${p.label} +${p.xp}`).join(' · ')}</div>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-xs text-parchment/55">Rarity never changes. Attributes only rise through levels, up to each card's maximum level.</p>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-ghost min-h-[52px] rounded-xl px-8" onClick={onTeam}>BACK TO TEAM BUILDER</button>
        <button type="button" className="btn-gold min-h-[52px] rounded-xl px-8" onClick={onAgain}>PLAY ANOTHER MATCH</button>
      </div>
    </div>
  )
}
