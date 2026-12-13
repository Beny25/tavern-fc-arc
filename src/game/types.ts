/** Core game types. Pure data shapes: no React, no chain code. */

export type Position = 'Goalkeeper' | 'Forward' | 'Midfielder' | 'Defender'
export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary'
export type AttrKey = 'spd' | 'sho' | 'pas' | 'def' | 'phy'
export type Attributes = Readonly<Record<AttrKey, number>>
export type SlotRole = 'GK' | 'DEF' | 'MID' | 'FWD'
export type FormationId = '1-1-2-1' | '1-1-2-1-attack'
export type CoachStyle = 'Counter Attack' | 'Defensive Wall' | 'Possession' | 'High Press'
export type Side = 'home' | 'away'

export type Species =
  | 'raccoon' | 'hare' | 'boar' | 'mouse' | 'badger' | 'tortoise'
  | 'cat' | 'magpie' | 'ram' | 'drake' | 'bat' | 'lion'
  | 'fox' | 'bear' | 'owl' | 'wolf'

export type SkillType = 'shot' | 'pass' | 'tackle' | 'save' | 'counter' | 'stamina' | 'clutch'

export interface Skill {
  readonly name: string
  readonly type: SkillType
  /** Additive probability bonus (0.08 = +8%), or stamina drain reduction for 'stamina'. */
  readonly value: number
  readonly description: string
}

export interface ArtSpec {
  readonly species: Species
  readonly fur: string
  readonly belly: string
  readonly tunic: string
  readonly trim: string
  readonly accessory: 'bandana' | 'hood' | 'eyepatch' | 'feather' | 'scar' | 'crown' | 'horns' | 'helm' | 'monocle' | 'cape' | 'none'
  readonly expression: 'grin' | 'smirk' | 'grumpy' | 'cheer' | 'sly' | 'roar'
}

export interface PlayerTemplate {
  readonly id: number
  readonly name: string
  readonly title: string
  readonly position: Position
  readonly rarity: Rarity
  readonly base: Attributes
  readonly skill: Skill
  readonly art: ArtSpec
  readonly flavor: string
}

/** Tactical modifiers a Coach applies. All additive fractions unless noted. */
export interface CoachEffect {
  control: number
  pass: number
  press: number
  shotChance: number
  shotQuality: number
  concededQuality: number
  save: number
  counterShot: number
  counterQuality: number
  chain: number
  /** Stamina drain delta: +0.3 means players tire 30% faster. */
  drain: number
}

export interface CoachTemplate {
  readonly id: number
  readonly name: string
  readonly title: string
  readonly style: CoachStyle
  readonly rarity: Rarity
  readonly passiveName: string
  readonly passive: string
  readonly strengths: string
  readonly weakness: string
  readonly effect: Readonly<CoachEffect>
  readonly art: ArtSpec
  readonly flavor: string
}

export type CardKind = 'player' | 'coach'

/** A card the current owner holds. Rarity comes from the card record, never from progression. */
export interface OwnedCard {
  readonly instanceId: string
  readonly kind: CardKind
  readonly templateId: number
  readonly rarity: Rarity
  readonly source: 'onchain' | 'demo'
  /** Onchain token id (decimal string). Absent for demo cards. */
  readonly tokenId?: string
  readonly premium?: boolean
  /** Onchain player level (v5). Absent for demo/coach cards. */
  readonly level?: number
}

/** What the match engine needs for one player. */
export interface PlayerSnapshot {
  readonly id: string
  readonly name: string
  readonly position: Position
  readonly level: number
  readonly attrs: Attributes
  readonly skill: Skill
}

export interface CoachSnapshot {
  readonly id: string
  readonly name: string
  readonly style: CoachStyle
  readonly level: number
  readonly effect: CoachEffect
}

export interface TeamSetup {
  readonly name: string
  readonly formation: FormationId
  /** Exactly five players (1 GK, 1 DF, 2 MF, 1 FW), already ordered to match the formation slots. */
  readonly players: readonly PlayerSnapshot[]
  readonly coach: CoachSnapshot
}
