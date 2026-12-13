/** Seeded random helpers so a match can be replayed and tested deterministically. */
export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const randInt = (rng: Rng, min: number, max: number): number =>
  min + Math.floor(rng() * (max - min + 1))

export const chance = (rng: Rng, p: number): boolean => rng() < p

export function pickWeighted<T>(rng: Rng, items: readonly T[], weight: (t: T) => number): T {
  const weights = items.map((i) => Math.max(0.0001, weight(i)))
  const total = weights.reduce((s, w) => s + w, 0)
  let r = rng() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

export const pick = <T,>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)]

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
