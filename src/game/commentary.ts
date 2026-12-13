import type { BattleOutcome, BattleRound } from './battle'
import { PLAYER_TEMPLATES } from './data/players'

export interface CommentaryLine { round: number; minute: number; text: string; goal: boolean }
const name = (id: number) => PLAYER_TEMPLATES[id]?.name ?? 'the tavern rogue'
const first = (id: number) => name(id).split(' ')[0]

/** Deterministic English commentary for the locked ghost-battle replay. */
export function battleCommentary(
  outcome: BattleOutcome,
  homePlayers: readonly number[],
  awayPlayers: readonly number[],
  homeName = 'Your Tavern',
  awayName = 'the Ghosts',
): CommentaryLine[] {
  const lines: CommentaryLine[] = [{ round: 0, minute: 1, goal: false,
    text: `Kick-off at the tavern! ${homeName} against ${awayName}, five against five under the lanterns.` }]
  outcome.rounds.forEach((r: BattleRound) => {
    const minute = 5 + r.round * 9
    const homeShooter = homePlayers[r.round % 2 === 0 ? 4 : 3]
    const awayShooter = awayPlayers[r.round % 2 === 0 ? 4 : 2]
    if (r.homeGoal && r.awayGoal) lines.push({ round: r.round + 1, minute, goal: true,
      text: `GOAL! ${name(homeShooter)} buries it for ${homeName}! But ${name(awayShooter)} answers at the other end — ${r.homeScore} to ${r.awayScore}, absolute tavern chaos!` })
    else if (r.homeGoal) lines.push({ round: r.round + 1, minute, goal: true,
      text: `GOAL! ${first(homePlayers[2])} slips it through and ${name(homeShooter)} finishes! ${homeName} lead ${r.homeScore} to ${r.awayScore}!` })
    else if (r.awayGoal) lines.push({ round: r.round + 1, minute, goal: true,
      text: `GOAL for the ghosts! ${name(awayShooter)} beats ${name(homePlayers[0])} — it is ${r.homeScore} to ${r.awayScore}.` })
    else lines.push({ round: r.round + 1, minute, goal: false, text: r.round % 2 === 0
      ? `${name(homeShooter)} lets fly… ${name(awayPlayers[0])} gets down and keeps it out! Still ${r.homeScore} to ${r.awayScore}.`
      : `${name(awayPlayers[3])} threads the pass, ${name(awayShooter)} shoots, but ${name(homePlayers[1])} throws a boot in the way!` })
  })
  lines.push({ round: 11, minute: 90, goal: false, text: outcome.winner === 1
    ? `Full time! ${homeName} take it ${outcome.homeGoals} to ${outcome.awayGoals}. The tavern erupts!`
    : outcome.winner === 2
      ? `Full time. The ghosts hold on, ${outcome.awayGoals} to ${outcome.homeGoals}. ${homeName} will want that one back.`
      : `Full time, honours even at ${outcome.homeGoals} to ${outcome.awayGoals}. Nobody blinks in the tavern tonight.` })
  return lines
}
