/**
 * Balance harness: `bun run scripts/balance-sim.ts`
 * Simulates many matches to check goal rates and that no coach dominates.
 */
import { COACH_TEMPLATES } from '../src/game/data/coaches'
import { PLAYER_TEMPLATES } from '../src/game/data/players'
import { simulateMatch } from '../src/game/engine/simulate'
import { buildBotTeam, buildTeam, coachSnapshot, playerSnapshot } from '../src/game/teams'
import type { FormationId } from '../src/game/types'

const N = 1500
const starters = (tag: string, ids: number[]) => ids.map((i) => playerSnapshot(`${tag}${i}`, PLAYER_TEMPLATES[i], 3))
const team = (tag: string, coachId: number, f: FormationId, ids = [5, 4, 2, 3, 0]) =>
  buildTeam(tag, starters(tag, ids), coachSnapshot(`${tag}c`, coachId, 3), f)

let goals = 0, draws = 0, homeWins = 0
for (let s = 0; s < N; s++) {
  const r = simulateMatch(team('h', 0, '1-1-2-1'), team('a', 0, '1-1-2-1'), s + 1)
  goals += r.score.home + r.score.away
  if (r.winner === 'draw') draws++
  if (r.winner === 'home') homeWins++
}
console.log(`mirror 1-1-2-1: goals/match ${(goals / N).toFixed(2)} draws ${((draws / N) * 100).toFixed(0)}% homeWin ${((homeWins / N) * 100).toFixed(0)}%`)

console.log('\nCoach matrix (row win% vs column, same cards, 1-1-2-1; ties split)')
console.log(['', ...COACH_TEMPLATES.map((c) => c.style.slice(0, 8).padEnd(9))].join(' '))
for (const a of COACH_TEMPLATES) {
  const row: string[] = [a.style.slice(0, 8).padEnd(9)]
  for (const b of COACH_TEMPLATES) {
    let w = 0
    for (let s = 0; s < N; s++) {
      const r = simulateMatch(team('h', a.id, '1-1-2-1'), team('a', b.id, '1-1-2-1'), s + 7)
      w += r.winner === 'home' ? 1 : r.winner === 'draw' ? 0.5 : 0
    }
    row.push(`${((w / N) * 100).toFixed(0)}%`.padEnd(9))
  }
  console.log(row.join(' '))
}

console.log('\nFormation: front-foot vs balanced (same 1-1-2-1 shape)')
let w12 = 0, g12 = 0, g111 = 0
for (let s = 0; s < N; s++) {
  const r = simulateMatch(team('h', 1, '1-1-2-1-attack'), team('a', 1, '1-1-2-1'), s + 3)
  w12 += r.winner === 'home' ? 1 : r.winner === 'draw' ? 0.5 : 0
  g12 += r.score.home; g111 += r.score.away
}
console.log(`front-foot win ${((w12 / N) * 100).toFixed(0)}%  goals ${(g12 / N).toFixed(2)} vs ${(g111 / N).toFixed(2)}`)

console.log('\nStarter squad vs bot')
let bw = 0, bd = 0, bg = 0
for (let s = 0; s < N; s++) {
  const me = team('h', 0, s % 2 ? '1-1-2-1' : '1-1-2-1-attack', [5, 4, 2, 3, 0])
  const r = simulateMatch(me, buildBotTeam(s, 3), s + 11)
  if (r.winner === 'home') bw++
  else if (r.winner === 'draw') bd++
  bg += r.score.home + r.score.away
}
console.log(`win ${((bw / N) * 100).toFixed(0)}% draw ${((bd / N) * 100).toFixed(0)}% goals ${(bg / N).toFixed(2)}`)
const sample = simulateMatch(team('h', 0, '1-1-2-1'), team('a', 3, '1-1-2-1-attack'), 42)
console.log(`\nsample: ${sample.score.home}-${sample.score.away}, ${sample.events.length} events`)
