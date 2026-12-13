/**
 * All tunable balance numbers live here. Nothing in the UI hardcodes a stat, XP value or probability.
 * These are PLACEHOLDER values for the prototype.
 */
import type { AttrKey, CoachEffect, CoachStyle, FormationId, Position, Rarity, SlotRole } from './types'

export const ATTR_KEYS: readonly AttrKey[] = ['spd', 'sho', 'pas', 'def', 'phy']
export const ATTR_LABEL: Record<AttrKey, string> = { spd: 'SPD', sho: 'SHO', pas: 'PAS', def: 'DEF', phy: 'PHY' }

export const RARITIES: readonly Rarity[] = ['Common', 'Rare', 'Epic', 'Legendary']
export const RARITY_MAX_LEVEL: Record<Rarity, number> = { Common: 10, Rare: 15, Epic: 20, Legendary: 25 }
/** Higher rarities grow slightly faster per level. */
export const RARITY_GROWTH_MULT: Record<Rarity, number> = { Common: 1, Rare: 1.1, Epic: 1.2, Legendary: 1.3 }
export const ATTRIBUTE_CAP = 99

/** Attribute points gained per level, by position (before rarity multiplier, floored after). */
export const GROWTH_PER_LEVEL: Record<Position, Record<AttrKey, number>> = {
  Forward: { spd: 0.5, sho: 1.0, pas: 0.4, def: 0.1, phy: 0.4 },
  Midfielder: { spd: 0.5, sho: 0.4, pas: 1.0, def: 0.5, phy: 0.5 },
  Defender: { spd: 0.3, sho: 0.1, pas: 0.4, def: 1.0, phy: 0.8 },
  Goalkeeper: { spd: 0.4, sho: 0.05, pas: 0.5, def: 1.1, phy: 0.7 },
}

/** XP needed to go from `level` to `level + 1`. */
export const xpToNextLevel = (level: number): number => 80 + 35 * (level - 1)

/** Coach tactical effects get stronger per level (all fields except stamina drain). */
export const COACH_LEVEL_SCALE = 0.03

export const XP = {
  played: 40,
  win: 25, // small win bonus, applied on top of the played XP
  draw: 10,
  perGoal: 8,
  perAssist: 5,
  perTackle: 3,
  perSave: 4,
  maxActionBonus: 30,
  managerWin: 30,
  managerDraw: 18,
  managerLoss: 12,
  managerPerLevel: 150,
} as const

export interface FormationData {
  id: FormationId
  label: string
  blurb: string
  slots: readonly SlotRole[]
  control: number
  shotChance: number
  shotQuality: number
  concededQuality: number
  maxPasses: number
}

export const FORMATIONS: Record<FormationId, FormationData> = {
  '1-1-2-1': {
    id: '1-1-2-1', label: 'Balanced Five', blurb: 'GK, one back, two midfielders, one striker. Steady control and longer moves.',
    slots: ['GK', 'DEF', 'MID', 'MID', 'FWD'], control: 0.04, shotChance: 0, shotQuality: 0, concededQuality: 0, maxPasses: 4,
  },
  '1-1-2-1-attack': {
    id: '1-1-2-1-attack', label: 'Front Foot', blurb: 'Same 1-1-2-1 shape, pushed higher: more shots, less control, exposed back.',
    slots: ['GK', 'DEF', 'MID', 'MID', 'FWD'], control: -0.05, shotChance: 0.07, shotQuality: 0.03, concededQuality: -0.04, maxPasses: 3,
  },
}

export const SLOT_POSITION: Record<SlotRole, Position> = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward' }
export const SLOT_LABEL: Record<SlotRole, string> = { GK: 'Keeper', DEF: 'Back', MID: 'Mid', FWD: 'Front' }
/** Stat multiplier for a player placed outside their natural position. */
export const OUT_OF_POSITION_MULT = 0.88

/**
 * Coach matchup edges: extra effect applied to `style` when facing `vs`.
 * Cycle: Wolf > Owl > Bear > Fox > Wolf. Other pairings are neutral.
 */
export const MATCHUP_EDGES: readonly { style: CoachStyle; vs: CoachStyle; delta: Partial<CoachEffect>; note: string }[] = [
  { style: 'High Press', vs: 'Possession', delta: { press: 0.07 }, note: 'The press smothers patient passing.' },
  { style: 'Possession', vs: 'Defensive Wall', delta: { shotQuality: 0.1 }, note: 'Patience wears the wall down.' },
  { style: 'Defensive Wall', vs: 'Counter Attack', delta: { concededQuality: 0.09 }, note: 'No space to counter into.' },
  { style: 'Counter Attack', vs: 'High Press', delta: { counterShot: 0.12 }, note: 'The press leaves space to run into.' },
]

export const ENGINE = {
  phases: 28,
  basePass: 0.74,
  passScale: 260,
  baseShot: 0.56,
  chainShotBonus: 0.015,
  baseOnTarget: 0.5,
  shotScale: 240,
  baseSave: 0.4,
  saveScale: 220,
  controlExponent: 2,
  staminaFloor: 0.65,
  basePassiveDrain: 0.6,
  baseActionDrain: 1.7,
  clutchMinute: 60,
  /** Random swing, so stronger teams win more often but never always. */
  rngNoise: 0.04,
} as const

/** Bot opponents: pool of template ids they may field (commons only, so starter squads can compete). */
export const BOT = {
  playerPool: [0, 1, 2, 3, 4, 5],
  coachPool: [0, 1, 2, 3],
  name: 'Crooked Crown Rovers',
  maxLevelOffset: 1,
} as const
