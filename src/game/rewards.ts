/**
 * Post-match XP rewards. Pure: takes a match result and the cards that played, returns XP gains.
 * Only XP is awarded here. Attributes derive from level at read time, and rarity is never touched.
 */
import { XP } from './balance'
import type { MatchResult } from './engine/types'
import { clampXp, levelInfo } from './progression'
import type { CardKind, Rarity } from './types'

export interface RewardInput {
  instanceId: string
  kind: CardKind
  templateId: number
  rarity: Rarity
  xpBefore: number
}

export interface CardReward extends RewardInput {
  xpGained: number
  xpAfter: number
  levelBefore: number
  levelAfter: number
  parts: { label: string; xp: number }[]
}

export type Outcome = 'win' | 'draw' | 'loss'

export interface MatchRewards {
  outcome: Outcome
  rewards: CardReward[]
  managerXp: number
}

export function outcomeFor(result: MatchResult): Outcome {
  return result.winner === 'home' ? 'win' : result.winner === 'draw' ? 'draw' : 'loss'
}

export function computeRewards(result: MatchResult, entries: readonly RewardInput[]): MatchRewards {
  const outcome = outcomeFor(result)
  const bonus = outcome === 'win' ? XP.win : outcome === 'draw' ? XP.draw : 0
  const rewards = entries.map((e): CardReward => {
    const parts: { label: string; xp: number }[] = [{ label: 'Played the match', xp: XP.played }]
    if (bonus > 0) parts.push({ label: outcome === 'win' ? 'Win bonus' : 'Draw bonus', xp: bonus })
    if (e.kind === 'player') {
      const s = result.players[e.instanceId]
      if (s) {
        const actions = Math.min(
          XP.maxActionBonus,
          s.goals * XP.perGoal + s.assists * XP.perAssist + s.tackles * XP.perTackle + s.saves * XP.perSave,
        )
        if (actions > 0) parts.push({ label: 'Match actions', xp: actions })
      }
    }
    const xpGained = parts.reduce((sum, p) => sum + p.xp, 0)
    const xpAfter = clampXp(e.xpBefore + xpGained, e.rarity)
    return {
      ...e, xpGained, xpAfter, parts,
      levelBefore: levelInfo(e.xpBefore, e.rarity).level,
      levelAfter: levelInfo(xpAfter, e.rarity).level,
    }
  })
  const managerXp = outcome === 'win' ? XP.managerWin : outcome === 'draw' ? XP.managerDraw : XP.managerLoss
  return { outcome, rewards, managerXp }
}

export const managerLevel = (managerXp: number): number => 1 + Math.floor(managerXp / XP.managerPerLevel)
