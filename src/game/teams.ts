/**
 * Turns owned cards (or catalog templates) into engine-ready teams, and builds the bot opponent.
 */
import { BOT, FORMATIONS, OUT_OF_POSITION_MULT, RARITY_MAX_LEVEL, SLOT_POSITION } from './balance'
import { getCoachTemplate } from './data/coaches'
import { getPlayerTemplate } from './data/players'
import { mulberry32, pick, randInt } from './engine/rng'
import { attributesAtLevel, coachEffectAtLevel, sumAttributes } from './progression'
import type {
  Attributes, CoachSnapshot, FormationId, PlayerSnapshot, PlayerTemplate, SlotRole, TeamSetup,
} from './types'

export function playerSnapshot(id: string, t: PlayerTemplate, level: number): PlayerSnapshot {
  return { id, name: t.name, position: t.position, level, attrs: attributesAtLevel(t, level), skill: t.skill }
}

export function coachSnapshot(id: string, templateId: number, level: number): CoachSnapshot {
  const t = getCoachTemplate(templateId)
  if (!t) throw new Error(`Unknown coach template ${templateId}`)
  return { id, name: t.name, style: t.style, level, effect: coachEffectAtLevel(t, level) }
}

/** Fit score for a player in a slot: natural position is best. */
const fitScore = (p: PlayerSnapshot, slot: SlotRole): number => (p.position === SLOT_POSITION[slot] ? 1 : OUT_OF_POSITION_MULT)

/**
 * Assign five players to the 1 GK / 1 DF / 2 MF / 1 FW slots to minimise
 * out-of-position penalties. Ties keep the user's pick order.
 */
export function assignSlots(players: readonly PlayerSnapshot[], formation: FormationId): PlayerSnapshot[] {
  const slots = FORMATIONS[formation].slots
  const indices = players.map((_, i) => i)
  const perms: number[][] = []
  const walk = (prefix: number[], rest: number[]) => {
    if (!rest.length) { perms.push(prefix); return }
    rest.forEach((v, i) => walk([...prefix, v], rest.filter((_, j) => j !== i)))
  }
  walk([], indices)
  let best = perms[0] ?? []
  let bestScore = -Infinity
  for (const perm of perms) {
    const score = perm.reduce((sum, pi, si) => sum + fitScore(players[pi], slots[si]) * 100 + sumAttributes(players[pi].attrs) * 0.001 * (si + 1), 0)
    if (score > bestScore + 1e-9) { bestScore = score; best = perm }
  }
  return best.map((i) => players[i])
}

export function isOutOfPosition(p: PlayerSnapshot, slot: SlotRole): boolean {
  return p.position !== SLOT_POSITION[slot]
}

export function teamTotals(players: readonly PlayerSnapshot[]): Attributes {
  const t = { spd: 0, sho: 0, pas: 0, def: 0, phy: 0 }
  for (const p of players) for (const k of Object.keys(t) as (keyof Attributes)[]) t[k] += p.attrs[k]
  return t
}

export function buildTeam(
  name: string, players: readonly PlayerSnapshot[], coach: CoachSnapshot, formation: FormationId,
): TeamSetup {
  return { name, formation, players: assignSlots(players, formation), coach }
}

/** Bot opponent built from catalog templates. Levels track the human team so progression stays meaningful. */
export function buildBotTeam(seed: number, humanAvgLevel: number): TeamSetup {
  const rng = mulberry32(seed ^ 0x9e3779b9)
  // Legal 5v5 from starter commons: GK 5, DF 4, MF 2+3, one FW (0 or 1).
  const picks = [5, 4, 2, 3, rng() < 0.5 ? 0 : 1]
  const coachId = pick(rng, BOT.coachPool)
  const formation: FormationId = rng() < 0.5 ? '1-1-2-1' : '1-1-2-1-attack'
  const players = picks.map((id) => {
    const t = getPlayerTemplate(id)!
    const level = Math.max(1, Math.min(RARITY_MAX_LEVEL[t.rarity], Math.round(humanAvgLevel) + randInt(rng, -BOT.maxLevelOffset, BOT.maxLevelOffset) - (t.rarity === 'Common' ? 0 : 2)))
    return playerSnapshot(`bot-p${id}`, t, level)
  })
  const coachLevel = Math.max(1, Math.round(humanAvgLevel) - 1)
  const coach = coachSnapshot(`bot-c${coachId}`, coachId, coachLevel)
  return buildTeam(BOT.name, players, coach, formation)
}
