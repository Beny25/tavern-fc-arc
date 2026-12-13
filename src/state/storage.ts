/**
 * Prototype progress lives in this browser's localStorage. It is NOT onchain.
 * Keyed per owner (wallet address or demo) so switching wallets never mixes progress.
 */
import type { FormationId } from '@/game/types'

export interface Record3 {
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
}

export interface Progress {
  v: 1
  /** Total XP per card instance id. Level is derived from this. */
  cardXp: Record<string, number>
  record: Record3
  managerXp: number
  team: { players: string[]; coach: string | null; formation: FormationId }
  /** Demo mode only: whether the local practice starter pack was opened. */
  demoClaimed: boolean
}

export const emptyProgress = (): Progress => ({
  v: 1,
  cardXp: {},
  record: { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 },
  managerXp: 0,
  team: { players: [], coach: null, formation: '1-1-2-1' },
  demoClaimed: false,
})

const PREFIX = 'tavernfc.v1.'
export const MODE_KEY = `${PREFIX}mode`

export function loadProgress(ownerKey: string | null): Progress {
  if (!ownerKey) return emptyProgress()
  try {
    const raw = localStorage.getItem(PREFIX + ownerKey)
    if (!raw) return emptyProgress()
    const parsed = JSON.parse(raw) as Partial<Progress>
    if (parsed.v !== 1) return emptyProgress()
    const team = { ...emptyProgress().team, ...parsed.team }
    if (team.formation !== '1-1-2-1' && team.formation !== '1-1-2-1-attack') team.formation = '1-1-2-1'
    return { ...emptyProgress(), ...parsed, record: { ...emptyProgress().record, ...parsed.record }, team }
  } catch {
    return emptyProgress()
  }
}

export function saveProgress(ownerKey: string | null, p: Progress): boolean {
  if (!ownerKey) return false
  try {
    localStorage.setItem(PREFIX + ownerKey, JSON.stringify(p))
    return true
  } catch {
    return false
  }
}
