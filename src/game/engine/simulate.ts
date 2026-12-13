/**
 * Auto-battle simulation. Pure and deterministic for a given seed.
 * Considers attributes, position fit, formation, coach effects (with matchup edges),
 * stamina and randomness. No UI or chain code in here.
 */
import { ENGINE, FORMATIONS, MATCHUP_EDGES, OUT_OF_POSITION_MULT, SLOT_POSITION } from '../balance'
import { NO_EFFECT } from '../data/coaches'
import type { AttrKey, CoachEffect, PlayerSnapshot, Side, SkillType, SlotRole, TeamSetup } from '../types'
import { describe } from './commentary'
import { chance, clamp, mulberry32, pickWeighted, randInt, type Rng } from './rng'
import type { EventType, MatchEvent, MatchResult, PlayerMatchStats, TeamStats, Zone } from './types'

interface Rt {
  snap: PlayerSnapshot
  slot: SlotRole
  side: Side
  stamina: number
  fit: number
  stats: PlayerMatchStats
}

interface RtTeam {
  side: Side
  setup: TeamSetup
  players: Rt[]
  fx: CoachEffect
  formation: (typeof FORMATIONS)[keyof typeof FORMATIONS]
  stats: TeamStats
  phases: number
}

const other = (s: Side): Side => (s === 'home' ? 'away' : 'home')

function resolveEffect(own: TeamSetup, opp: TeamSetup): CoachEffect {
  const fx: CoachEffect = { ...NO_EFFECT, ...own.coach.effect }
  for (const edge of MATCHUP_EDGES) {
    if (edge.style === own.coach.style && edge.vs === opp.coach.style) {
      for (const k of Object.keys(edge.delta) as (keyof CoachEffect)[]) fx[k] += edge.delta[k] ?? 0
    }
  }
  return fx
}

function buildTeam(side: Side, setup: TeamSetup, opp: TeamSetup): RtTeam {
  const formation = FORMATIONS[setup.formation]
  const players = setup.players.map((snap, i): Rt => {
    const slot = formation.slots[i]
    return {
      snap, slot, side, stamina: 100,
      fit: snap.position === SLOT_POSITION[slot] ? 1 : OUT_OF_POSITION_MULT,
      stats: { side, name: snap.name, goals: 0, assists: 0, passes: 0, shots: 0, tackles: 0, saves: 0, finalStamina: 100 },
    }
  })
  return {
    side, setup, players, formation, fx: resolveEffect(setup, opp), phases: 0,
    stats: { possession: 0, passes: 0, passesCompleted: 0, shots: 0, shotsOnTarget: 0, tackles: 0, saves: 0, goals: 0 },
  }
}

const eff = (p: Rt, k: AttrKey): number =>
  p.snap.attrs[k] * p.fit * (ENGINE.staminaFloor + (1 - ENGINE.staminaFloor) * (p.stamina / 100))

function skill(p: Rt, type: SkillType, minute: number): number {
  let v = p.snap.skill.type === type ? p.snap.skill.value : 0
  if (p.snap.skill.type === 'clutch' && minute >= ENGINE.clutchMinute && (type === 'shot' || type === 'pass')) {
    v += p.snap.skill.value
  }
  return v
}

export function simulateMatch(homeSetup: TeamSetup, awaySetup: TeamSetup, seed: number): MatchResult {
  const rng: Rng = mulberry32(seed)
  const teams: Record<Side, RtTeam> = {
    home: buildTeam('home', homeSetup, awaySetup),
    away: buildTeam('away', awaySetup, homeSetup),
  }
  const all = [...teams.home.players, ...teams.away.players]
  const score = { home: 0, away: 0 }
  const events: MatchEvent[] = []
  let counterFor: Side | null = null
  let minute = 0

  const tire = (p: Rt, t: RtTeam, mult = 1) => {
    const skillSave = p.snap.skill.type === 'stamina' ? p.snap.skill.value : 0
    const amount = ENGINE.baseActionDrain * clamp(1.3 - p.snap.attrs.phy / 150, 0.6, 1.2) * mult
    p.stamina = Math.max(5, p.stamina - amount * Math.max(0.2, 1 + t.fx.drain - skillSave))
  }

  const emit = (
    type: EventType, attackSide: Side, zone: Zone,
    o: { side?: Side | null; actor?: Rt; target?: Rt; passes?: number; counter?: boolean } = {},
  ) => {
    const id = events.length
    const counter = o.counter ?? false
    const stamina: Record<string, number> = {}
    for (const p of all) stamina[p.snap.id] = Math.round(p.stamina)
    events.push({
      id, minute, type, attackSide, zone, counter,
      side: o.side === undefined ? (o.actor ? o.actor.side : null) : o.side,
      actorId: o.actor?.snap.id, targetId: o.target?.snap.id, passes: o.passes,
      highlight: type === 'goal' || type === 'save' || type === 'shot' || type === 'halftime' || type === 'fulltime',
      score: { ...score },
      text: describe(type, counter, o.actor?.snap.name ?? '', o.target?.snap.name ?? '', seed, id),
      stamina,
    })
  }

  const control = (t: RtTeam): number => {
    const outfield = t.players.filter((p) => p.slot !== 'GK')
    const avg = outfield.reduce((s, p) => s + eff(p, 'pas') * 0.4 + eff(p, 'spd') * 0.2 + eff(p, 'phy') * 0.2 + eff(p, 'def') * 0.2, 0) / outfield.length
    return Math.max(1, avg * (1 + t.fx.control + t.formation.control))
  }

  const turnover = (winner: RtTeam, probability = 0.6) => {
    counterFor = chance(rng, probability) ? winner.side : null
  }

  function attack(A: RtTeam, D: RtTeam, counter: boolean) {
    A.phases++
    const maxPasses = A.formation.maxPasses + Math.floor(A.fx.chain)
    const nPasses = randInt(rng, 1, maxPasses)
    let carrier = pickWeighted(rng, A.players.filter((p) => p.slot !== 'GK'), (p) => eff(p, 'pas') + (p.slot === 'MID' ? 25 : 0) + (p.slot === 'DEF' ? 10 : 0))
    const first = carrier
    let assister: Rt | undefined
    let completed = 0

    for (let n = 1; n <= nPasses; n++) {
      const last = n === nPasses
      const receiver = pickWeighted(
        rng, A.players.filter((p) => p !== carrier && p.slot !== 'GK'),
        (p) => eff(p, 'sho') * (last && p.slot === 'FWD' ? 3 : 1) + 10,
      )
      const closer = pickWeighted(rng, D.players.filter((p) => p.slot !== 'GK'), (p) => eff(p, 'def') + eff(p, 'spd') + 10)
      const pressure = eff(closer, 'def') * 0.6 + eff(closer, 'spd') * 0.4
      const pPass = clamp(
        ENGINE.basePass + (eff(carrier, 'pas') - pressure) / ENGINE.passScale + A.fx.pass - D.fx.press
        + skill(carrier, 'pass', minute) - skill(closer, 'tackle', minute) + (counter && n === 1 ? 0.05 : 0)
        + (rng() - 0.5) * ENGINE.rngNoise,
        0.3, 0.93,
      )
      tire(carrier, A)
      A.stats.passes++
      if (chance(rng, pPass)) {
        A.stats.passesCompleted++
        completed++
        carrier.stats.passes++
        assister = carrier
        carrier = receiver
      } else {
        const steal = chance(rng, 0.5) ? 'intercept' : 'tackle'
        closer.stats.tackles++
        D.stats.tackles++
        tire(closer, D)
        if (completed > 0) emit('pass', A.side, 'mid', { actor: first, target: carrier, passes: completed, counter })
        emit(steal, A.side, 'mid', { actor: closer })
        turnover(D)
        return
      }
    }

    emit('pass', A.side, 'final', { actor: first, target: carrier, passes: completed, counter })
    const shooter = carrier
    const sMinute = minute
    const pShot = clamp(
      ENGINE.baseShot + A.formation.shotChance + A.fx.shotChance + ENGINE.chainShotBonus * completed
      + (counter ? A.fx.counterShot : 0) + (rng() - 0.5) * ENGINE.rngNoise,
      0.15, 0.92,
    )
    const defender = pickWeighted(rng, D.players.filter((p) => p.slot !== 'GK'), (p) => eff(p, 'def') + 10)
    if (!chance(rng, pShot)) {
      defender.stats.tackles++
      D.stats.tackles++
      tire(defender, D)
      emit('tackle', A.side, 'final', { actor: defender })
      turnover(D)
      return
    }

    const sq = eff(shooter, 'sho') * 0.6 + eff(shooter, 'spd') * 0.15 + eff(assister ?? shooter, 'pas') * 0.25
    const block = eff(defender, 'def') * 0.6 + eff(defender, 'phy') * 0.4
    const pOnTarget = clamp(
      ENGINE.baseOnTarget + (sq - block) / ENGINE.shotScale + A.formation.shotQuality + A.fx.shotQuality
      - (D.fx.concededQuality + D.formation.concededQuality)
      + (counter ? A.fx.counterQuality + skill(shooter, 'counter', sMinute) : 0)
      + skill(shooter, 'shot', sMinute) + (rng() - 0.5) * ENGINE.rngNoise,
      0.15, 0.88,
    )
    shooter.stats.shots++
    A.stats.shots++
    tire(shooter, A, 1.4)
    emit('shot', A.side, 'final', { actor: shooter, counter })

    if (!chance(rng, pOnTarget)) {
      if (chance(rng, 0.35)) {
        defender.stats.tackles++
        D.stats.tackles++
        emit('block', A.side, 'goal', { actor: defender })
        turnover(D, 0.5)
      } else {
        emit('miss', A.side, 'goal', { actor: shooter })
        turnover(D, 0.3)
      }
      return
    }

    A.stats.shotsOnTarget++
    const keeper = D.players.find((p) => p.slot === 'GK') ?? D.players[0]
    const keeperPow = eff(keeper, 'def') * 0.5 + eff(keeper, 'phy') * 0.35 + eff(keeper, 'spd') * 0.15
    const pSave = clamp(
      ENGINE.baseSave + (keeperPow - sq) / ENGINE.saveScale + D.fx.save + skill(keeper, 'save', sMinute)
      + (rng() - 0.5) * ENGINE.rngNoise,
      0.12, 0.8,
    )
    tire(keeper, D)
    if (chance(rng, pSave)) {
      keeper.stats.saves++
      D.stats.saves++
      emit('save', A.side, 'goal', { actor: keeper, target: shooter })
      turnover(D)
      return
    }

    score[A.side]++
    A.stats.goals++
    shooter.stats.goals++
    if (assister && assister !== shooter) assister.stats.assists++
    emit('goal', A.side, 'goal', { actor: shooter, target: assister && assister !== shooter ? assister : undefined, counter })
    counterFor = null
  }

  emit('kickoff', 'home', 'mid', { side: null })
  const half = Math.floor(ENGINE.phases / 2)
  for (let i = 0; i < ENGINE.phases; i++) {
    minute = Math.round(((i + 0.5) / ENGINE.phases) * 90)
    if (i === half) emit('halftime', 'home', 'mid', { side: null })

    let attacker: Side
    let counter = false
    if (counterFor) {
      attacker = counterFor
      counter = true
    } else {
      const k = ENGINE.controlExponent
      const ch = control(teams.home) ** k
      const ca = control(teams.away) ** k
      attacker = rng() < ch / (ch + ca) ? 'home' : 'away'
    }
    counterFor = null
    attack(teams[attacker], teams[other(attacker)], counter)

    for (const t of [teams.home, teams.away]) {
      for (const p of t.players) {
        const skillSave = p.snap.skill.type === 'stamina' ? p.snap.skill.value : 0
        p.stamina = Math.max(5, p.stamina - ENGINE.basePassiveDrain * Math.max(0.2, 1 + t.fx.drain - skillSave))
      }
    }
  }
  minute = 90
  emit('fulltime', 'home', 'mid', { side: null })

  const totalPhases = teams.home.phases + teams.away.phases || 1
  teams.home.stats.possession = Math.round((teams.home.phases / totalPhases) * 100)
  teams.away.stats.possession = 100 - teams.home.stats.possession
  const players: Record<string, PlayerMatchStats> = {}
  for (const p of all) {
    p.stats.finalStamina = Math.round(p.stamina)
    players[p.snap.id] = p.stats
  }
  return {
    seed, home: homeSetup, away: awaySetup, events, score: { ...score },
    winner: score.home === score.away ? 'draw' : score.home > score.away ? 'home' : 'away',
    stats: { home: teams.home.stats, away: teams.away.stats },
    players,
  }
}
