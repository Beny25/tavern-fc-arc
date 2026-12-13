/**
 * Game logic tests: `bun test src/game`
 * Covers the offchain loop: starter roster -> team -> auto battle -> rewards -> progression.
 */
import { describe, expect, test } from 'bun:test'
import { FORMATIONS, RARITY_MAX_LEVEL } from '../src/game/balance'
import { COACH_TEMPLATES } from '../src/game/data/coaches'
import { PLAYER_TEMPLATES } from '../src/game/data/players'
import { simulateMatch } from '../src/game/engine/simulate'
import { levelInfo, attributesAtLevel, totalXpForMaxLevel, coachEffectAtLevel } from '../src/game/progression'
import { computeRewards } from '../src/game/rewards'
import { assignSlots, buildBotTeam, buildTeam, coachSnapshot, playerSnapshot } from '../src/game/teams'
import { computeBattleRounds, deriveBattleSeed } from '../src/game/battle'
import type { Rarity } from '../src/game/types'

const starterTeam = (formation: '1-1-2-1' | '1-1-2-1-attack' = '1-1-2-1', coach = 0) =>
  buildTeam('You', [5, 4, 2, 3, 0].map((i) => playerSnapshot(`p${i}`, PLAYER_TEMPLATES[i], 1)), coachSnapshot('c', coach, 1), formation)

describe('catalog', () => {
  test('14 players and 6 coaches with contract-matching rarities', () => {
    expect(PLAYER_TEMPLATES).toHaveLength(14)
    expect(COACH_TEMPLATES).toHaveLength(6)
    const r: Rarity[] = PLAYER_TEMPLATES.map((p) => p.rarity)
    expect(r.slice(0, 6).every((x) => x === 'Common')).toBe(true)
    expect(r.slice(6, 9).every((x) => x === 'Rare')).toBe(true)
    expect(r.slice(9, 11).every((x) => x === 'Epic')).toBe(true)
    expect(r[11]).toBe('Legendary')
    expect(r[12]).toBe('Epic')
    expect(r[13]).toBe('Legendary')
    expect(COACH_TEMPLATES.map((c) => c.rarity)).toEqual(['Common', 'Common', 'Rare', 'Rare', 'Epic', 'Legendary'])
    expect(COACH_TEMPLATES.map((c) => c.style)).toEqual(['Counter Attack', 'Defensive Wall', 'Possession', 'High Press', 'Possession', 'High Press'])
  })
  test('starter pack fields a legal 5v5: 1 GK, 1 defender, 2 midfielders, 2 forwards', () => {
    const pos = PLAYER_TEMPLATES.slice(0, 6).map((p) => p.position)
    expect(pos.filter((p) => p === 'Forward')).toHaveLength(2)
    expect(pos.filter((p) => p === 'Midfielder')).toHaveLength(2)
    expect(pos.filter((p) => p === 'Defender')).toHaveLength(1)
    expect(pos.filter((p) => p === 'Goalkeeper')).toHaveLength(1)
  })
})

describe('progression', () => {
  test('max levels by rarity: 10 / 15 / 20 / 25', () => {
    expect(RARITY_MAX_LEVEL).toEqual({ Common: 10, Rare: 15, Epic: 20, Legendary: 25 })
    for (const r of Object.keys(RARITY_MAX_LEVEL) as Rarity[]) {
      expect(levelInfo(10 ** 9, r).level).toBe(RARITY_MAX_LEVEL[r])
      expect(levelInfo(totalXpForMaxLevel(r), r).maxed).toBe(true)
    }
  })
  test('levels never exceed the cap and attributes stay bounded', () => {
    for (const t of PLAYER_TEMPLATES) {
      const max = attributesAtLevel(t, 999)
      for (const k of Object.keys(max) as (keyof typeof max)[]) {
        expect(max[k]).toBeLessThanOrEqual(99)
        expect(max[k]).toBeGreaterThanOrEqual(t.base[k])
      }
    }
  })
  test('base data is never mutated by progression', () => {
    const before = JSON.stringify(PLAYER_TEMPLATES)
    for (const t of PLAYER_TEMPLATES) attributesAtLevel(t, 10)
    for (const c of COACH_TEMPLATES) coachEffectAtLevel(c, 10)
    expect(JSON.stringify(PLAYER_TEMPLATES)).toBe(before)
    expect(Object.isFrozen(PLAYER_TEMPLATES)).toBe(true)
  })
  test('coach effects strengthen with level', () => {
    const a = coachEffectAtLevel(COACH_TEMPLATES[0], 1).counterShot
    const b = coachEffectAtLevel(COACH_TEMPLATES[0], 10).counterShot
    expect(b).toBeGreaterThan(a)
  })
})

describe('team building', () => {
  test('slots are filled by natural position', () => {
    const snaps = [0, 3, 5, 2, 4].map((i) => playerSnapshot(`p${i}`, PLAYER_TEMPLATES[i], 1))
    expect(assignSlots(snaps, '1-1-2-1').map((p) => p.position)).toEqual(['Goalkeeper', 'Defender', 'Midfielder', 'Midfielder', 'Forward'])
  })
  test('every formation is 1 GK, 1 DF, 2 MF, 1 FW', () => {
    for (const f of Object.values(FORMATIONS)) expect(f.slots).toEqual(['GK', 'DEF', 'MID', 'MID', 'FWD'])
    expect(buildBotTeam(7, 1).players.map((p) => p.position)).toEqual(['Goalkeeper', 'Defender', 'Midfielder', 'Midfielder', 'Forward'])
  })
})

describe('auto battle', () => {
  test('is deterministic per seed and well formed', () => {
    const bot = buildBotTeam(7, 1)
    const a = simulateMatch(starterTeam(), bot, 123)
    const b = simulateMatch(starterTeam(), bot, 123)
    expect(a.events.map((e) => e.text)).toEqual(b.events.map((e) => e.text))
    expect(a.score).toEqual(b.score)
    expect(a.events[0].type).toBe('kickoff')
    expect(a.events.at(-1)?.type).toBe('fulltime')
    expect(a.events.some((e) => e.type === 'halftime')).toBe(true)
    expect(a.score.home + a.score.away).toBe(a.events.filter((e) => e.type === 'goal').length)
    expect(a.stats.home.possession + a.stats.away.possession).toBe(100)
  })
  test('goal rate is sensible and results vary', () => {
    let goals = 0
    const outcomes = new Set<string>()
    for (let s = 1; s <= 200; s++) {
      const r = simulateMatch(starterTeam('1-1-2-1-attack', 3), buildBotTeam(s, 1), s)
      goals += r.score.home + r.score.away
      outcomes.add(r.winner)
    }
    expect(goals / 200).toBeGreaterThan(1.5)
    expect(goals / 200).toBeLessThan(7)
    expect(outcomes.size).toBe(3)
  })
  test('stronger levels help but do not guarantee wins', () => {
    const strong = buildTeam('S', [5, 4, 2, 3, 0].map((i) => playerSnapshot(`p${i}`, PLAYER_TEMPLATES[i], 10)), coachSnapshot('c', 0, 10), '1-1-2-1')
    const weak = buildTeam('W', [5, 4, 2, 3, 0].map((i) => playerSnapshot(`w${i}`, PLAYER_TEMPLATES[i], 1)), coachSnapshot('d', 0, 1), '1-1-2-1')
    let w = 0
    let l = 0
    for (let s = 1; s <= 300; s++) {
      const r = simulateMatch(strong, weak, s)
      if (r.winner === 'home') w++
      if (r.winner === 'away') l++
    }
    expect(w).toBeGreaterThan(l)
    expect(l).toBeGreaterThan(0)
  })
  test('no coach dominates every matchup', () => {
    const rates = COACH_TEMPLATES.map((a) => {
      let wins = 0
      for (const b of COACH_TEMPLATES) {
        if (a.id === b.id) continue
        for (let s = 1; s <= 150; s++) {
          const r = simulateMatch(starterTeam('1-1-2-1', a.id), buildTeam('X', [5, 4, 2, 3, 0].map((i) => playerSnapshot(`x${i}`, PLAYER_TEMPLATES[i], 1)), coachSnapshot('k', b.id, 1), '1-1-2-1'), s)
          if (r.winner === 'home') wins++
        }
      }
      return wins / (150 * (COACH_TEMPLATES.length - 1))
    })
    for (const r of rates) {
      expect(r).toBeGreaterThan(0.25)
      expect(r).toBeLessThan(0.6)
    }
  })
})

describe('rewards', () => {
  test('XP is granted for a completed match, win bonus on wins, rarity untouched', () => {
    const team = starterTeam()
    const bot = buildBotTeam(3, 1)
    let win = simulateMatch(team, bot, 1)
    for (let s = 2; s < 400 && win.winner !== 'home'; s++) win = simulateMatch(team, bot, s)
    const entries = [...team.players.map((p) => ({ instanceId: p.id, kind: 'player' as const, templateId: Number(p.id.slice(1)), rarity: 'Common' as Rarity, xpBefore: 0 })),
      { instanceId: 'c', kind: 'coach' as const, templateId: 0, rarity: 'Common' as Rarity, xpBefore: 0 }]
    const res = computeRewards(win, entries)
    expect(res.outcome).toBe('win')
    expect(res.rewards.every((r) => r.xpGained >= 65)).toBe(true)
    expect(res.rewards.every((r) => r.rarity === 'Common')).toBe(true)
    const loss = computeRewards({ ...win, winner: 'away' }, entries)
    expect(loss.rewards[0].xpGained).toBeLessThan(res.rewards[0].xpGained)
    expect(loss.rewards[0].xpGained).toBeGreaterThan(0)
  })
  test('XP accumulates across matches into level-ups, capped by rarity', () => {
    const team = starterTeam()
    const bot = buildBotTeam(5, 1)
    const m = simulateMatch(team, bot, 9)
    let xp = 0
    for (let i = 0; i < 60; i++) {
      xp = computeRewards(m, [{ instanceId: 'p0', kind: 'player', templateId: 0, rarity: 'Common', xpBefore: xp }]).rewards[0].xpAfter
    }
    expect(levelInfo(xp, 'Common').level).toBe(10)
    expect(levelInfo(xp, 'Common').maxed).toBe(true)
  })
})

import { isValidTeamName, normalizeTeamName } from '../src/lib/teamName'
describe('team name normalization', () => {
  test('trailing/double spaces from mobile keyboards still validate', () => {
    expect(normalizeTeamName('Bandit FC ')).toBe('Bandit FC')
    expect(isValidTeamName(normalizeTeamName('Bandit FC '))).toBe(true)
    expect(isValidTeamName(normalizeTeamName('  Bandit   FC  '))).toBe(true)
    expect(isValidTeamName(normalizeTeamName('Bandit! FC'))).toBe(false)
    expect(isValidTeamName(normalizeTeamName('FC'))).toBe(false)
  })
})

import { isExpiredPending, isValidDailySecret, pickDailySecret } from '../src/lib/daily'
describe('daily pack recovery', () => {
  const secret = `0x${'ab'.repeat(32)}` as const
  test('valid secret is reused, never overwritten by a retry', () => {
    expect(isValidDailySecret(secret)).toBe(true)
    expect(pickDailySecret(secret, () => `0x${'cd'.repeat(32)}`)).toBe(secret)
    expect(pickDailySecret('garbage', () => secret)).toBe(secret)
    expect(pickDailySecret(null, () => secret)).toBe(secret)
    expect(isValidDailySecret('0x1234')).toBe(false)
  })
  test('expired pending from an earlier day can commit again', () => {
    expect(isExpiredPending({ pending: true, commitDay: 10n, canCommitToday: true }, 11n)).toBe(true)
    expect(isExpiredPending({ pending: true, commitDay: 11n, canCommitToday: false }, 11n)).toBe(false)
    expect(isExpiredPending({ pending: true, commitDay: 10n, canCommitToday: false }, 11n)).toBe(false)
    expect(isExpiredPending(undefined, 11n)).toBe(false)
  })
})

describe('ghost battle mirror (contract computeBattleScore)', () => {
  const seed = '0x1111111111111111111111111111111111111111111111111111111111111111' as const
  test('fixed vector matches the Solidity test vector', () => {
    const o = computeBattleRounds(seed,
      { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 },
      { players: [5, 4, 2, 3, 1], coachTemplate: 1, formation: 1 })
    expect(o.homeGoals).toBe(3)
    expect(o.awayGoals).toBe(4)
    expect(o.winner).toBe(2)
    expect(o.rounds).toHaveLength(10)
    expect(o.rounds[9].homeScore).toBe(3)
    expect(o.rounds[9].awayScore).toBe(4)
  })
  test('replay is deterministic and seed derivation is stable', () => {
    const side = { players: [11, 4, 7, 10, 13], coachTemplate: 5, formation: 1 }
    const opp = { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 }
    expect(computeBattleRounds(seed, side, opp)).toEqual(computeBattleRounds(seed, side, opp))
    const derived = deriveBattleSeed({
      secret: seed, futureBlockHash: seed, battleId: 0n,
      challengerHash: seed, defenderHash: seed,
    })
    expect(derived).toMatch(/^0x[0-9a-f]{64}$/)
    expect(deriveBattleSeed({
      secret: seed, futureBlockHash: seed, battleId: 1n,
      challengerHash: seed, defenderHash: seed,
    })).not.toBe(derived)
  })
  test('onchain levels raise thresholds (level bonus mirror)', () => {
    const base = computeBattleRounds(seed,
      { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 },
      { players: [5, 4, 2, 3, 1], coachTemplate: 1, formation: 1 })
    const leveled = computeBattleRounds(seed,
      { players: [5, 4, 2, 3, 0], levels: [10, 10, 10, 10, 10], coachTemplate: 0, formation: 0 },
      { players: [5, 4, 2, 3, 1], levels: [1, 1, 1, 1, 1], coachTemplate: 1, formation: 1 })
    expect(leveled.rounds[0].homeThreshold).toBeGreaterThan(base.rounds[0].homeThreshold)
    expect(leveled.rounds[0].awayThreshold).toBeLessThan(base.rounds[0].awayThreshold)
  })
  test('stronger ghost team wins more often over many seeds', () => {
    let wins = 0, losses = 0
    for (let i = 0; i < 100; i++) {
      const s = `0x${i.toString(16).padStart(64, '0')}` as const
      const o = computeBattleRounds(s,
        { players: [11, 4, 7, 10, 13], coachTemplate: 5, formation: 0 },
        { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 })
      if (o.winner === 1) wins++
      else if (o.winner === 2) losses++
      expect(o.homeGoals).toBeLessThanOrEqual(10)
      expect(o.awayGoals).toBeLessThanOrEqual(10)
    }
    expect(wins).toBeGreaterThan(losses)
  })
})

import { battleCommentary } from '../src/game/commentary'
describe('battle commentary', () => {
  test('deterministic English lines cover kickoff, goals and full time', () => {
    const seed = '0x1111111111111111111111111111111111111111111111111111111111111111' as const
    const outcome = computeBattleRounds(seed,
      { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 },
      { players: [5, 4, 2, 3, 1], coachTemplate: 1, formation: 1 })
    const lines = battleCommentary(outcome, [5, 4, 2, 3, 0], [5, 4, 2, 3, 1], 'Bandit FC', 'Crooked Crow')
    expect(lines).toHaveLength(12)
    expect(lines[0].text).toContain('Kick-off')
    expect(lines.some((l) => l.goal && l.text.includes('GOAL'))).toBe(true)
    expect(lines[11].text).toContain('Full time')
    expect(battleCommentary(outcome, [5, 4, 2, 3, 0], [5, 4, 2, 3, 1], 'Bandit FC', 'Crooked Crow')).toEqual(lines)
  })
})

import { pitchFrame } from '../src/game/pitchReplay'
describe('pitch replay animation frames', () => {
  const seed = '0x1111111111111111111111111111111111111111111111111111111111111111' as const
  const outcome = computeBattleRounds(seed,
    { players: [5, 4, 2, 3, 0], coachTemplate: 0, formation: 0 },
    { players: [5, 4, 2, 3, 1], coachTemplate: 1, formation: 1 })
  test('10 tokens move, ball passes then shoots, deterministic', () => {
    for (let r = 0; r < 10; r++) {
      const frames = [0, 1, 2, 3].map((s) => pitchFrame(outcome, r, s))
      expect(frames[0].tokens).toHaveLength(10)
      expect(pitchFrame(outcome, r, 2)).toEqual(frames[2])
      // Ball travels during the attack and players shift position.
      const ballPath = new Set(frames.map((f) => `${f.ball.x.toFixed(1)},${f.ball.y.toFixed(1)}`))
      expect(ballPath.size).toBeGreaterThan(2)
      const moved = frames[3].tokens.some((t, i) => Math.abs(t.x - frames[0].tokens[i].x) > 1)
      expect(moved).toBe(true)
      for (const f of frames) for (const t of f.tokens) {
        expect(t.x).toBeGreaterThanOrEqual(4); expect(t.x).toBeLessThanOrEqual(96)
        expect(t.y).toBeGreaterThanOrEqual(10); expect(t.y).toBeLessThanOrEqual(90)
      }
    }
  })
  test('goal rounds end in the goal mouth, non-goal rounds saved/blocked', () => {
    outcome.rounds.forEach((round, r) => {
      const end = pitchFrame(outcome, r, 3)
      if (round.homeGoal || round.awayGoal) {
        expect(end.action).toBe('goal')
        expect(end.ball.x === 97.5 || end.ball.x === 2.5).toBe(true)
      } else {
        expect(['save', 'block']).toContain(end.action)
      }
    })
  })
})
