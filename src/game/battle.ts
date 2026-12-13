/**
 * Async PvC ghost-team battle scoring — exact TypeScript mirror of
 * TavernFCCards.computeBattleScore (v4). The contract recomputes this score
 * onchain at reveal and reverts on a mismatched claim, so this mirror only
 * drives playback/replay; it can never forge a result.
 *
 * Inputs are locked snapshot template ids + onchain levels in slot order
 * [GK, DEF, MID, MID, FWD] plus coach/formation. Level bonus is +1 to every
 * stat per level above 1, capped at +10 and 99 — same as the contract. Anyone can replay a battle from its
 * revealed seed + locked snapshots with computeBattleRounds().
 */
import { encodeAbiParameters, keccak256, type Hex } from 'viem'
import { getPlayerTemplate } from './data/players'

export const BATTLE_ROUNDS = 10

/** Coach style codes mirror the contract: 0 Counter, 1 Wall, 2 Possession, 3 Press. */
export const COACH_BATTLE: readonly { style: number; power: number }[] = [
  { style: 0, power: 52 }, // Fox Tactician — Counter Attack
  { style: 1, power: 52 }, // Iron Bear — Defensive Wall
  { style: 2, power: 62 }, // Wise Owl — Possession
  { style: 3, power: 62 }, // Mad Wolf — High Press
  { style: 2, power: 72 }, // Golden Badger — Possession
  { style: 3, power: 84 }, // Lionheart Gaffer — High Press
]

export interface BattleSide {
  /** Player template ids, slot order [GK, DEF, MID, MID, FWD]. */
  readonly players: readonly number[]
  /** Onchain player levels, same slot order. Defaults to all level 1. */
  readonly levels?: readonly number[]
  readonly coachTemplate: number
  /** 0 = Balanced Five, 1 = Front Foot (attack). */
  readonly formation: number
}

export interface BattleRound {
  readonly round: number
  readonly homeRoll: number
  readonly awayRoll: number
  readonly homeThreshold: number
  readonly awayThreshold: number
  readonly homeGoal: boolean
  readonly awayGoal: boolean
  readonly homeScore: number
  readonly awayScore: number
}

export interface BattleOutcome {
  readonly homeGoals: number
  readonly awayGoals: number
  /** 0 draw, 1 home (challenger), 2 away (defender) — contract encoding. */
  readonly winner: 0 | 1 | 2
  readonly rounds: readonly BattleRound[]
}

function teamScores(side: BattleSide): { attack: number; defense: number; control: number } {
  const stat = (slot: number, key: 'spd' | 'sho' | 'pas' | 'def' | 'phy'): number => {
    const t = getPlayerTemplate(side.players[slot])
    if (!t) throw new Error(`Unknown player template ${side.players[slot]}`)
    const bonus = Math.min(10, Math.max(0, (side.levels?.[slot] ?? 1) - 1))
    return Math.min(99, t.base[key] + bonus)
  }
  const coach = COACH_BATTLE[side.coachTemplate]
  if (!coach) throw new Error(`Unknown coach template ${side.coachTemplate}`)
  return {
    attack: 3 * stat(4, 'sho') + 2 * stat(4, 'spd') + stat(2, 'sho') + stat(3, 'sho')
      + stat(2, 'pas') + stat(3, 'pas') + stat(1, 'pas'),
    defense: 3 * stat(0, 'def') + 2 * stat(0, 'phy') + 2 * stat(1, 'def') + stat(1, 'phy')
      + stat(2, 'def') + stat(3, 'def'),
    control: 2 * (stat(2, 'pas') + stat(3, 'pas')) + stat(1, 'pas') + stat(0, 'pas')
      + stat(4, 'pas') + 2 * coach.power,
  }
}

/** Coach style cycle: Press > Possession > Wall > Counter > Press. */
function styleBeats(style: number, vs: number): boolean {
  return (style === 3 && vs === 2) || (style === 2 && vs === 1)
    || (style === 1 && vs === 0) || (style === 0 && vs === 3)
}

/** Per-mille goal chance for one round, clamped to [40, 450]. Integer math
 *  truncates toward zero, matching Solidity int256 division. */
function goalThreshold(
  attack: number, defense: number, controlDiff: number,
  coachEdge: boolean, ownFormation: number, oppFormation: number,
): number {
  let t = 180 + Math.trunc((attack - defense) / 3) + Math.trunc(controlDiff / 20)
  if (coachEdge) t += 30
  t += ownFormation === 1 ? 25 : 10
  t += oppFormation === 1 ? 20 : -10
  return Math.max(40, Math.min(450, t))
}

function sideThreshold(own: BattleSide, opp: BattleSide): number {
  const o = teamScores(own)
  const p = teamScores(opp)
  return goalThreshold(
    o.attack, p.defense, o.control - p.control,
    styleBeats(COACH_BATTLE[own.coachTemplate].style, COACH_BATTLE[opp.coachTemplate].style),
    own.formation, opp.formation,
  )
}

/** Deterministic rounds + final score for a revealed battle seed. */
export function computeBattleRounds(seed: Hex, home: BattleSide, away: BattleSide): BattleOutcome {
  const homeThreshold = sideThreshold(home, away)
  const awayThreshold = sideThreshold(away, home)
  const rounds: BattleRound[] = []
  let homeScore = 0
  let awayScore = 0
  for (let round = 0; round < BATTLE_ROUNDS; round++) {
    const word = BigInt(keccak256(encodeAbiParameters(
      [{ type: 'bytes32' }, { type: 'uint256' }], [seed, BigInt(round)],
    )))
    const homeRoll = Number(word % 1000n)
    const awayRoll = Number((word >> 128n) % 1000n)
    const homeGoal = homeRoll < homeThreshold
    const awayGoal = awayRoll < awayThreshold
    if (homeGoal) homeScore++
    if (awayGoal) awayScore++
    rounds.push({
      round, homeRoll, awayRoll, homeThreshold, awayThreshold,
      homeGoal, awayGoal, homeScore, awayScore,
    })
  }
  return {
    homeGoals: homeScore,
    awayGoals: awayScore,
    winner: homeScore > awayScore ? 1 : awayScore > homeScore ? 2 : 0,
    rounds,
  }
}

/** Battle seed derivation, mirroring revealBattle: secret + hash of the block
 *  after the commit block + battle id + both locked snapshot hashes. */
export function deriveBattleSeed(args: {
  secret: Hex
  futureBlockHash: Hex
  battleId: bigint
  challengerHash: Hex
  defenderHash: Hex
}): Hex {
  return keccak256(encodeAbiParameters(
    [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'uint256' }, { type: 'bytes32' }, { type: 'bytes32' }],
    [args.secret, args.futureBlockHash, args.battleId, args.challengerHash, args.defenderHash],
  ))
}
