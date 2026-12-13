import type { Side, TeamSetup } from '../types'

export type EventType =
  | 'kickoff' | 'pass' | 'intercept' | 'tackle' | 'shot' | 'save' | 'miss' | 'block' | 'goal' | 'halftime' | 'fulltime'

export type Zone = 'own' | 'mid' | 'final' | 'goal'

export interface MatchEvent {
  id: number
  minute: number
  type: EventType
  /** Team of the acting player. Null for kickoff, half time and full time. */
  side: Side | null
  /** Team that had the ball when this move started. Zones are relative to its attack direction. */
  attackSide: Side
  zone: Zone
  actorId?: string
  targetId?: string
  /** Completed passes in a pass event. */
  passes?: number
  counter: boolean
  highlight: boolean
  score: { home: number; away: number }
  text: string
  /** Stamina (0-100) for every player after this event. */
  stamina: Record<string, number>
}

export interface TeamStats {
  possession: number
  passes: number
  passesCompleted: number
  shots: number
  shotsOnTarget: number
  tackles: number
  saves: number
  goals: number
}

export interface PlayerMatchStats {
  side: Side
  name: string
  goals: number
  assists: number
  passes: number
  shots: number
  tackles: number
  saves: number
  finalStamina: number
}

export interface MatchResult {
  seed: number
  home: TeamSetup
  away: TeamSetup
  events: MatchEvent[]
  score: { home: number; away: number }
  winner: Side | 'draw'
  stats: Record<Side, TeamStats>
  players: Record<string, PlayerMatchStats>
}
