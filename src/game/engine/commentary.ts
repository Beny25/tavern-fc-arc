/** Commentary text for match events. Pure: given an event shape and names, returns a line. */
import { mulberry32, pick } from './rng'
import type { EventType } from './types'

const LINES: Record<EventType | 'pass_counter', readonly string[]> = {
  kickoff: [
    'The tavern doors swing open and the ball is in play!',
    'Tankards down, boots up. Kick-off!',
  ],
  pass: [
    '{a} threads the ball through to {t}.',
    '{a} picks out {t} with a cheeky pass.',
    'Neat footwork from {a}, finding {t}.',
    '{a} slides it across to {t}.',
  ],
  pass_counter: [
    'Counter attack! {a} launches {t} down the flank.',
    'Won it and gone! {a} releases {t} on the break.',
  ],
  intercept: [
    '{a} reads it and steals the pass!',
    'Intercepted by {a}. Sneaky.',
    '{a} pinches the ball out of the air.',
  ],
  tackle: [
    '{a} crunches in with a proper tackle.',
    'Great challenge by {a}, the move is dead.',
    '{a} wins it back cleanly.',
  ],
  shot: [
    '{a} lets fly!',
    '{a} pulls the trigger!',
    'Here comes the shot from {a}!',
  ],
  save: [
    'Saved! {a} gets down to keep it out.',
    '{a} stands tall and denies it!',
    'What a stop by {a}!',
  ],
  miss: [
    '{a} blazes it over the barrels.',
    'Wide! {a} will want that one back.',
    'It sails into the tavern wall.',
  ],
  block: [
    '{a} throws a boot in and blocks it!',
    'Blocked by {a}, bravely done.',
  ],
  goal: [
    'GOAL! {a} buries it!',
    'GOAL! {a} finds the net and the crowd roars!',
    'It is in! {a} scores!',
  ],
  halftime: ['Half time. Time to refill the tankards.'],
  fulltime: ['Full time! The final whistle echoes through the tavern.'],
}

export function describe(
  type: EventType, counter: boolean, actor: string, target: string, seed: number, id: number,
): string {
  const key = type === 'pass' && counter ? 'pass_counter' : type
  const rng = mulberry32((seed ^ Math.imul(id + 1, 7919)) >>> 0)
  return pick(rng, LINES[key]).replace('{a}', actor).replace('{t}', target)
}
