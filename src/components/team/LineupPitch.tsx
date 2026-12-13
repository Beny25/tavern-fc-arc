import { motion } from 'framer-motion'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { FORMATIONS, SLOT_LABEL, SLOT_POSITION } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { isOutOfPosition } from '@/game/teams'
import type { FormationId, OwnedCard, PlayerSnapshot, SlotRole } from '@/game/types'
import { cn } from '@/lib/cn'
import { useGame } from '@/state/GameContext'

/** Slot positions on the pitch (percent). Defence on the left, attack on the right. */
export const SLOT_XY: Record<FormationId, { x: number; y: number }[]> = {
  '1-1-2-1': [{ x: 10, y: 50 }, { x: 30, y: 50 }, { x: 55, y: 28 }, { x: 55, y: 72 }, { x: 85, y: 50 }],
  '1-1-2-1-attack': [{ x: 10, y: 50 }, { x: 34, y: 50 }, { x: 60, y: 24 }, { x: 60, y: 76 }, { x: 88, y: 50 }],
}

/** Place picked cards into slots: best natural fit first, picks keep their order otherwise. */
export function placePicks(cards: OwnedCard[], formation: FormationId, ordered?: readonly PlayerSnapshot[]): (OwnedCard | null)[] {
  const slots = FORMATIONS[formation].slots
  if (ordered && ordered.length === slots.length) {
    const byId = new Map(cards.map((c) => [c.instanceId, c]))
    return ordered.map((p) => byId.get(p.id) ?? null)
  }
  const out: (OwnedCard | null)[] = slots.map(() => null)
  const rest: OwnedCard[] = []
  for (const c of cards) {
    const t = getPlayerTemplate(c.templateId)
    const idx = slots.findIndex((s, i) => !out[i] && t && SLOT_POSITION[s] === t.position)
    if (idx >= 0) out[idx] = c
    else rest.push(c)
  }
  for (const c of rest) {
    const idx = out.findIndex((o) => !o)
    if (idx >= 0) out[idx] = c
  }
  return out
}

interface Props {
  formation: FormationId
  cards: OwnedCard[]
  ordered?: readonly PlayerSnapshot[]
  coach?: OwnedCard
  onRemove?: (id: string) => void
}

export function LineupPitch({ formation, cards, ordered, coach, onRemove }: Props) {
  const { levelOf } = useGame()
  const slots = FORMATIONS[formation].slots
  const placed = placePicks(cards, formation, ordered)
  const xy = SLOT_XY[formation]
  const coachT = coach ? getCoachTemplate(coach.templateId) : undefined
  return (
    <div className="space-y-3">
      <div
        className="relative h-[350px] w-full overflow-hidden rounded-2xl border border-gold/40"
        style={{
          background:
            'repeating-linear-gradient(90deg, #1e3a22 0 12.5%, #1a321e 12.5% 25%)',
          boxShadow: 'inset 0 0 60px rgba(0,0,0,0.7)',
        }}
      >
        <div className="pointer-events-none absolute inset-3 rounded-lg border border-parchment/25" />
        <div className="pointer-events-none absolute bottom-3 left-1/2 top-3 w-px bg-parchment/25" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-parchment/25" />
        <div className="pointer-events-none absolute bottom-[30%] left-3 top-[30%] w-14 rounded-r-lg border border-l-0 border-parchment/25" />
        <div className="pointer-events-none absolute bottom-[30%] right-3 top-[30%] w-14 rounded-l-lg border border-r-0 border-parchment/25" />
        {slots.map((role: SlotRole, i) => {
          const card = placed[i]
          const t = card ? getPlayerTemplate(card.templateId) : undefined
          const info = card ? levelOf(card) : undefined
          const oop = card && t ? isOutOfPosition({ position: t.position } as PlayerSnapshot, role) : false
          return (
            <motion.div
              key={`${formation}-${i}`}
              layout
              className="absolute"
              style={{ left: `${xy[i].x}%`, top: `${xy[i].y}%`, transform: 'translate(-50%,-50%)' }}
            >
              {card && t ? (
                <PlayerCard
                  template={t} rarity={card.rarity} level={info?.level} size="xs" className="w-[70px] sm:w-[104px]"
                  note={oop ? 'Out of pos.' : undefined}
                  onClick={onRemove ? () => onRemove(card.instanceId) : undefined}
                />
              ) : (
                <div className={cn('flex aspect-[5/7] w-[70px] sm:w-[104px] flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-dashed border-gold/50 bg-black/30 text-center')}>
                  <span className="font-display text-xs font-extrabold tracking-widest text-gold-hi">{SLOT_LABEL[role].toUpperCase()}</span>
                  <span className="px-2 text-[11px] text-parchment/70">Pick a {SLOT_POSITION[role]}</span>
                </div>
              )}
            </motion.div>
          )
        })}
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-gold/20 bg-black/30 p-2">
        {coach && coachT ? (
          <>
            <CoachCard template={coachT} rarity={coach.rarity} level={levelOf(coach).level} size="xs" />
            <div className="min-w-0 text-sm">
              <div className="font-display text-xs font-extrabold tracking-widest text-gold">COACH</div>
              <div className="truncate font-bold text-cream">{coachT.name}: {coachT.style}</div>
              <div className="line-clamp-2 text-xs text-parchment/70">{coachT.passive}</div>
            </div>
          </>
        ) : (
          <div className="flex h-[146px] w-full items-center justify-center text-sm text-parchment/60">No coach selected</div>
        )}
      </div>
    </div>
  )
}
