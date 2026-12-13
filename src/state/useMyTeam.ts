import { useMemo } from 'react'
import { attributesAtLevel } from '@/game/progression'
import { FORMATIONS } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { buildTeam, coachSnapshot, playerSnapshot, teamTotals } from '@/game/teams'
import type { OwnedCard, TeamSetup } from '@/game/types'
import { useGame } from './GameContext'

/** Resolve the saved selection into owned cards and, when complete, an engine-ready team. */
export function useMyTeam() {
  const { progress, cardById, levelOf } = useGame()
  return useMemo(() => {
    const { players: ids, coach: coachId, formation } = progress.team
    const playerCards = ids.map((id) => cardById.get(id)).filter((c): c is OwnedCard => !!c && c.kind === 'player')
    const coachCard = coachId ? cardById.get(coachId) : undefined
    const snaps = playerCards.map((c) => {
      const t = getPlayerTemplate(c.templateId)!
      return playerSnapshot(c.instanceId, t, levelOf(c).level)
    })
    const coachT = coachCard ? getCoachTemplate(coachCard.templateId) : undefined
    const coachSnap = coachCard && coachT ? coachSnapshot(coachCard.instanceId, coachCard.templateId, levelOf(coachCard).level) : null
    const complete = snaps.length === 5 && !!coachSnap
    const team: TeamSetup | null = complete ? buildTeam('Your Tavern Five', snaps, coachSnap, formation) : null
    const avgLevel = snaps.length ? snaps.reduce((s, p) => s + p.level, 0) / snaps.length : 1
    const totals = teamTotals(snaps)
    const slotRoles = FORMATIONS[formation].slots
    return { playerCards, coachCard, team, snaps, complete, avgLevel, totals, formation, slotRoles }
  }, [progress.team, cardById, levelOf])
}

export { attributesAtLevel }
