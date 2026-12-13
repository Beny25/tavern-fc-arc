import { Check, Package, Swords } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { LineupPitch } from '@/components/team/LineupPitch'
import { TeamTotals } from '@/components/team/TeamTotals'
import { Chip, EmptyState, SectionTitle } from '@/components/ui/bits'
import { FORMATIONS } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { attributesAtLevel } from '@/game/progression'
import type { FormationId, Position } from '@/game/types'
import { cn } from '@/lib/cn'
import { useGame } from '@/state/GameContext'
import { useMyTeam } from '@/state/useMyTeam'

export function TeamBuilderScreen() {
  const { roster, cardById, progress, levelOf, togglePlayer, setCoach, setFormation, navigate } = useGame()
  const { playerCards, coachCard, team, complete, totals } = useMyTeam()
  const [filter, setFilter] = useState<Position | 'All'>('All')

  const players = useMemo(() => [...cardById.values()].filter((c) => c.kind === 'player'), [cardById])
  const coaches = useMemo(() => [...cardById.values()].filter((c) => c.kind === 'coach'), [cardById])
  const selected = new Set(progress.team.players)
  const full = selected.size >= 5

  if (!roster.claimed || !roster.cards.length) {
    return (
      <EmptyState
        icon={<Package size={34} />} title="No cards to field yet"
        body="Claim your starter pack first. It gives you 6 players and 2 coaches to build a team with."
        action={<button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => navigate('starter')}>OPEN STARTER PACK</button>}
      />
    )
  }

  const shown = players.filter((c) => filter === 'All' || getPlayerTemplate(c.templateId)?.position === filter)
  const hint = complete
    ? 'Team ready.'
    : `Pick ${5 - playerCards.length > 0 ? `${5 - playerCards.length} more player${5 - playerCards.length > 1 ? 's' : ''}` : ''}${5 - playerCards.length > 0 && !coachCard ? ' and ' : ''}${!coachCard ? 'a coach' : ''}.`

  return (
    <div>
      <SectionTitle sub="Choose 5 players (1 GK, 1 DF, 2 MF, 1 FW), 1 coach and a formation from your free soulbound cards. Premium cards are optional collectible/tradable extras only — they cannot be fielded in the team or Arena. A player in the wrong slot loses 12% of their stats.">Team Builder</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="order-2 space-y-8 lg:order-1">
          <section aria-labelledby="pick-players">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 id="pick-players" className="mr-2 font-display text-lg font-extrabold text-cream">Players <span className="text-parchment/60">{selected.size}/5</span></h2>
              {(['All', 'Goalkeeper', 'Defender', 'Midfielder', 'Forward'] as const).map((p) => <Chip key={p} active={filter === p} onClick={() => setFilter(p)}>{p}</Chip>)}
            </div>
            <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-5 sm:grid-cols-3">
              {shown.map((c) => {
                const t = getPlayerTemplate(c.templateId)!
                const info = levelOf(c)
                const on = selected.has(c.instanceId)
                return (
                  <PlayerCard
                    key={c.instanceId} template={t} rarity={c.rarity} level={info.level} levelInfo={info} attrs={attributesAtLevel(t, info.level)}
                    size="sm" selected={on} premium={c.premium} note={c.premium ? 'Collectible only' : undefined}
                    disabled={c.premium || (!on && full)} onClick={() => togglePlayer(c.instanceId)}
                    corner={on ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-hi text-ink"><Check size={14} strokeWidth={3} /></span> : undefined}
                  />
                )
              })}
            </div>
          </section>
          <section aria-labelledby="pick-coach">
            <h2 id="pick-coach" className="mb-3 font-display text-lg font-extrabold text-cream">Coach <span className="text-parchment/60">{coachCard ? 1 : 0}/1</span></h2>
            <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-5 sm:grid-cols-3">
              {coaches.map((c) => {
                const t = getCoachTemplate(c.templateId)!
                const on = progress.team.coach === c.instanceId
                return (
                  <CoachCard
                    key={c.instanceId} template={t} rarity={c.rarity} level={levelOf(c).level} levelInfo={levelOf(c)} size="sm" selected={on}
                    premium={c.premium} note={c.premium ? 'Collectible only' : undefined} disabled={c.premium}
                    onClick={() => setCoach(c.instanceId)}
                    corner={on ? <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-hi text-ink"><Check size={14} strokeWidth={3} /></span> : undefined}
                  />
                )
              })}
            </div>
          </section>
        </div>

        <aside className="order-1 space-y-4 lg:sticky lg:top-24 lg:order-2 lg:self-start">
          <div className="panel p-4">
            <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">FORMATION</div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Formation">
              {(Object.keys(FORMATIONS) as FormationId[]).map((id) => {
                const f = FORMATIONS[id]
                const on = progress.team.formation === id
                return (
                  <button
                    key={id} type="button" role="radio" aria-checked={on} onClick={() => setFormation(id)}
                    className={cn('min-h-[44px] rounded-xl border p-3 text-left transition-colors', on ? 'border-gold-hi bg-gold/15' : 'border-gold/20 hover:border-gold/50')}
                  >
                    <div className="font-display text-lg font-black text-cream">{id.replace('-attack', '')}</div>
                    <div className="text-xs font-bold text-gold-hi">{f.label}</div>
                    <div className="mt-1 text-[11px] leading-snug text-parchment/65">{f.blurb}</div>
                  </button>
                )
              })}
            </div>
          </div>
          <LineupPitch
            formation={progress.team.formation} cards={playerCards} ordered={team?.players} coach={coachCard}
            onRemove={(id) => togglePlayer(id)}
          />
          <TeamTotals totals={totals} count={playerCards.length} />
          <button
            type="button" disabled={!complete} onClick={() => navigate('arena')}
            className="btn-gold flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl text-lg"
          >
            <Swords size={20} /> TO THE ARENA
          </button>
          <p className={cn('text-center text-sm', complete ? 'text-moss' : 'text-parchment/65')} role="status">{hint}</p>
        </aside>
      </div>
    </div>
  )
}
