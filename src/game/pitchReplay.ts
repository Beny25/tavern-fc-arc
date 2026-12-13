import type { BattleOutcome } from './battle'

export type PitchSide = 'home' | 'away'
export interface PitchToken { id: string; side: PitchSide; slot: number; x: number; y: number; active: boolean }
export interface PitchFrame {
  tokens: PitchToken[]
  ball: { x: number; y: number }
  attackSide: PitchSide
  action: 'pass' | 'shoot' | 'goal' | 'save' | 'block' | 'kickoff'
  scorerSide?: PitchSide
}

const BASE = [
  { x: 8, y: 50 }, { x: 24, y: 50 }, { x: 35, y: 26 }, { x: 35, y: 74 }, { x: 46, y: 50 },
] as const
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Deterministic visual replay frame for one locked battle round.
 * Purely presentational: it never decides the score — outcome comes from
 * computeBattleRounds (contract mirror). Step 0..3 = DEF pass -> MID pass ->
 * FWD receives -> shot (goal mouth, GK save, or defender block). When both
 * sides score in a round, steps 0-1 show the home attack and 2-3 the away
 * reply, so the animation matches the commentary's double-goal line.
 */
export function pitchFrame(outcome: BattleOutcome, roundIndex: number, step: number): PitchFrame {
  const round = outcome.rounds[clamp(roundIndex, 0, outcome.rounds.length - 1)]
  const s = clamp(step, 0, 3)
  const both = round.homeGoal && round.awayGoal
  const attackSide: PitchSide = both
    ? (s < 2 ? 'home' : 'away')
    : round.homeGoal ? 'home'
    : round.awayGoal ? 'away'
    : (round.homeRoll + round.awayRoll + round.round) % 2 === 0 ? 'home' : 'away'
  const goal = attackSide === 'home' ? round.homeGoal : round.awayGoal
  // Local step within this attack (both-goal rounds split 2+2).
  const local = both ? s % 2 : s
  const phases = both ? 2 : 4
  const progress = phases === 2 ? (local === 0 ? 0.45 : 1) : local / 3
  const midSlot = (round.round + (attackSide === 'home' ? round.homeRoll : round.awayRoll)) % 2 === 0 ? 2 : 3
  const chain = [1, midSlot, 4]
  const carrierSlot = progress < 0.34 ? chain[0] : progress < 0.67 ? chain[1] : chain[2]
  const dir = attackSide === 'home' ? 1 : -1
  const seedJitter = (side: PitchSide, slot: number) => {
    const roll = side === 'home' ? round.homeRoll : round.awayRoll
    return Math.sin((roll + 1) * (slot + 2) * (round.round + 1)) * 1.6
  }

  const tokens: PitchToken[] = []
  for (const side of ['home', 'away'] as const) {
    const sideDir = side === 'home' ? 1 : -1
    const attacking = side === attackSide
    for (let slot = 0; slot < 5; slot++) {
      const base = BASE[slot]
      // Everyone shifts with play: attackers push up, defenders drop back.
      const push = attacking ? progress * (slot === 0 ? 2 : 9) : -progress * (slot === 0 ? 1 : 4)
      let x = side === 'home' ? base.x + push : 100 - base.x - push
      let y = base.y + seedJitter(side, slot) + (attacking && slot === carrierSlot ? (50 - base.y) * 0.18 : 0)
      // Shooter steps into the box; defending GK comes off the line on a shot.
      if (attacking && slot === 4 && progress >= 0.67) x += sideDir * 7
      if (!attacking && slot === 0 && progress === 1) x += sideDir * 3
      const active = (attacking && slot === carrierSlot && progress < 1)
        || (progress === 1 && ((attacking && slot === 4) || (!attacking && slot === 0)))
      tokens.push({ id: `${side}-${slot}`, side, slot, x: clamp(x, 4, 96), y: clamp(y, 10, 90), active })
    }
  }

  const carrier = tokens.find((t) => t.side === attackSide && t.slot === carrierSlot)!
  const keeper = tokens.find((t) => t.side !== attackSide && t.slot === 0)!
  let ball = { x: carrier.x + dir * 2.4, y: carrier.y + 3.5 }
  let action: PitchFrame['action'] = 'pass'
  if (progress === 1) {
    if (goal) { ball = { x: attackSide === 'home' ? 97.5 : 2.5, y: 50 + seedJitter(attackSide, 4) * 2 }; action = 'goal' }
    else if ((round.homeRoll + round.awayRoll) % 2 === 0) { ball = { x: keeper.x - dir * 2, y: keeper.y + seedJitter('away', 0) }; action = 'save' }
    else {
      const blocker = tokens.find((t) => t.side !== attackSide && t.slot === 1)!
      ball = { x: blocker.x - dir * 2.5, y: blocker.y + 4 }; action = 'block'
    }
  } else if (progress >= 0.67) action = 'shoot'

  return { tokens, ball, attackSide, action, scorerSide: action === 'goal' ? attackSide : undefined }
}

export const PITCH_STEPS = 4
