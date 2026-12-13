/**
 * Coach card catalog (6 archetypes).
 * Template ids 0-5 mirror the TavernFCCards contract: 0-1 Common, 2-3 Rare.
 * Each coach trades something for something, so none is universally best.
 * Matchup edges live in balance.ts.
 */
import type { CoachEffect, CoachTemplate } from '../types'

export const NO_EFFECT: CoachEffect = {
  control: 0, pass: 0, press: 0, shotChance: 0, shotQuality: 0, concededQuality: 0,
  save: 0, counterShot: 0, counterQuality: 0, chain: 0, drain: 0,
}

const fx = (e: Partial<CoachEffect>): CoachEffect => ({ ...NO_EFFECT, ...e })

export const COACH_TEMPLATES: readonly CoachTemplate[] = Object.freeze([
  {
    id: 0, name: 'Fox Tactician', title: 'Reynard Ashwhisker', style: 'Counter Attack', rarity: 'Common',
    passiveName: 'Spring the Trap',
    passive: 'After winning the ball, the next attack is quicker and deadlier. Gives up some control.',
    strengths: 'Punishes teams that press or push forward.', weakness: 'Stalls against a Defensive Wall.',
    effect: fx({ counterShot: 0.22, counterQuality: 0.1, control: -0.04, pass: -0.02 }),
    art: { species: 'fox', fur: '#c4622d', belly: '#f1e1c3', tunic: '#3b2a1c', trim: '#d6a84a', accessory: 'monocle', expression: 'sly' },
    flavor: 'Always three moves ahead and one step behind the ball.',
  },
  {
    id: 1, name: 'Iron Bear', title: 'Gorm Hardpaw', style: 'Defensive Wall', rarity: 'Common',
    passiveName: 'Bar the Door',
    passive: 'Shots against you are harder and saves are easier. Your team attacks less often and tires slowly.',
    strengths: 'Smothers counter attacks and long shots.', weakness: 'Patient passing wears the wall down.',
    effect: fx({ concededQuality: 0.08, save: 0.08, shotChance: -0.06, control: -0.02, drain: -0.1 }),
    art: { species: 'bear', fur: '#5b4331', belly: '#a98a68', tunic: '#454a54', trim: '#c7a152', accessory: 'helm', expression: 'grumpy' },
    flavor: 'Has never lost a staring contest. Or a door.',
  },
  {
    id: 2, name: 'Wise Owl', title: 'Magistra Hootwell', style: 'Possession', rarity: 'Rare',
    passiveName: 'Patient Wings',
    passive: 'Longer, safer passing moves and more control of the ball. Fewer risky shots.',
    strengths: 'Beats a Defensive Wall with patience.', weakness: 'A High Press disrupts every pass.',
    effect: fx({ control: 0.08, pass: 0.06, chain: 1, shotQuality: 0.03, shotChance: -0.02, drain: -0.05 }),
    art: { species: 'owl', fur: '#8b6b4a', belly: '#e7d6b4', tunic: '#2f4a62', trim: '#e6c46a', accessory: 'monocle', expression: 'smirk' },
    flavor: 'Never rushes. Never misses a pass. Never forgets.',
  },
  {
    id: 3, name: 'Mad Wolf', title: 'Fenris Foamfang', style: 'High Press', rarity: 'Rare',
    passiveName: 'Hunt in Packs',
    passive: 'Hounds the opposition and wins the ball high. Players tire much faster.',
    strengths: 'Smothers Possession teams.', weakness: 'Leaves space behind for a Counter Attack.',
    effect: fx({ press: 0.08, control: 0.04, shotChance: 0.04, concededQuality: -0.03, drain: 0.3 }),
    art: { species: 'wolf', fur: '#6f7076', belly: '#d9d7d0', tunic: '#6e1f22', trim: '#d6a84a', accessory: 'scar', expression: 'roar' },
    flavor: 'Bites first. Asks about formations later.',
  },
  {
    id: 4, name: 'Golden Badger', title: 'Professor Setpiece', style: 'Possession', rarity: 'Epic',
    passiveName: 'Clockwork Tavern', passive: 'Patient passing with sharper final balls.',
    strengths: 'Breaks deep defenses.', weakness: 'High press can rush the plan.',
    effect: fx({ control: 0.09, pass: 0.07, chain: 1, shotQuality: 0.04, shotChance: -0.02, drain: 0.08 }),
    art: { species: 'badger', fur: '#55483f', belly: '#f2e7d2', tunic: '#274156', trim: '#f0d078', accessory: 'monocle', expression: 'smirk' },
    flavor: 'Every pass arrives like a paid tab.',
  },
  {
    id: 5, name: 'Lionheart Gaffer', title: 'King of the Tavern', style: 'High Press', rarity: 'Legendary',
    passiveName: 'Roar of the Regulars', passive: 'Relentless press and brave shooting.',
    strengths: 'Overwhelms careful teams.', weakness: 'Counter attacks find space.',
    effect: fx({ press: 0.1, control: 0.03, shotChance: 0.04, shotQuality: 0.02, concededQuality: -0.05, drain: 0.45 }),
    art: { species: 'lion', fur: '#c48b3c', belly: '#ffe9b8', tunic: '#5c1d24', trim: '#f6dc86', accessory: 'crown', expression: 'roar' },
    flavor: 'The whole tavern presses when he roars.',
  },
] satisfies readonly CoachTemplate[])

export const getCoachTemplate = (id: number): CoachTemplate | undefined => COACH_TEMPLATES[id]
