/**
 * Card progression. Level and XP are derived from a single running XP total.
 * Attributes are computed from IMMUTABLE base stats + level: nothing here ever writes
 * to a template, and rarity is never read from or written to progression state.
 */
import {
  ATTR_KEYS, ATTRIBUTE_CAP, COACH_LEVEL_SCALE, GROWTH_PER_LEVEL, RARITY_GROWTH_MULT,
  RARITY_MAX_LEVEL, xpToNextLevel,
} from './balance'
import type { Attributes, CoachEffect, CoachTemplate, PlayerTemplate, Rarity } from './types'

export interface LevelInfo {
  level: number
  /** XP earned inside the current level. */
  xpInto: number
  /** XP needed to finish the current level (0 at max level). */
  xpNeeded: number
  maxed: boolean
  maxLevel: number
}

export function totalXpForMaxLevel(rarity: Rarity): number {
  let total = 0
  for (let l = 1; l < RARITY_MAX_LEVEL[rarity]; l++) total += xpToNextLevel(l)
  return total
}

export function clampXp(totalXp: number, rarity: Rarity): number {
  return Math.max(0, Math.min(Math.floor(totalXp), totalXpForMaxLevel(rarity)))
}

export function levelInfo(totalXp: number, rarity: Rarity): LevelInfo {
  const maxLevel = RARITY_MAX_LEVEL[rarity]
  let xp = clampXp(totalXp, rarity)
  let level = 1
  while (level < maxLevel) {
    const need = xpToNextLevel(level)
    if (xp < need) return { level, xpInto: xp, xpNeeded: need, maxed: false, maxLevel }
    xp -= need
    level++
  }
  return { level: maxLevel, xpInto: 0, xpNeeded: 0, maxed: true, maxLevel }
}

export function attributesAtLevel(t: PlayerTemplate, level: number): Attributes {
  const lv = Math.max(1, Math.min(level, RARITY_MAX_LEVEL[t.rarity]))
  const out = {} as Record<(typeof ATTR_KEYS)[number], number>
  for (const k of ATTR_KEYS) {
    const gain = Math.floor(GROWTH_PER_LEVEL[t.position][k] * (lv - 1) * RARITY_GROWTH_MULT[t.rarity])
    out[k] = Math.min(ATTRIBUTE_CAP, t.base[k] + gain)
  }
  return out
}

export function coachEffectAtLevel(t: CoachTemplate, level: number): CoachEffect {
  const lv = Math.max(1, Math.min(level, RARITY_MAX_LEVEL[t.rarity]))
  const scale = 1 + COACH_LEVEL_SCALE * (lv - 1)
  const e = { ...t.effect }
  for (const k of Object.keys(e) as (keyof CoachEffect)[]) {
    if (k !== 'drain') e[k] = e[k] * scale
  }
  return e
}

export const sumAttributes = (a: Attributes): number => ATTR_KEYS.reduce((s, k) => s + a[k], 0)
