/**
 * Player card catalog (14 original characters).
 * Template ids 0-13 mirror the TavernFCCards contract: 0-5 Common, 6-8 Rare, 9-10 Epic, 11 Legendary.
 * Rarity and base attributes are constants. Progression never writes to this data.
 */
import type { PlayerTemplate } from '../types'

const deepFreeze = <T,>(v: T): T => Object.freeze(v)

export const PLAYER_TEMPLATES: readonly PlayerTemplate[] = deepFreeze([
  {
    id: 0, name: 'Pip Rustpaw', title: 'Gutter Prince', position: 'Forward', rarity: 'Common',
    base: { spd: 68, sho: 62, pas: 48, def: 28, phy: 45 },
    skill: { name: 'Quick Draw', type: 'shot', value: 0.06, description: '+6% shot accuracy.' },
    art: { species: 'raccoon', fur: '#7d7468', belly: '#cfc6b2', tunic: '#7a2f1d', trim: '#d6a84a', accessory: 'bandana', expression: 'smirk' },
    flavor: 'Pockets full of other people\u2019s goals.',
  },
  {
    id: 1, name: 'Bramble Bolt', title: 'Hedgerow Hare', position: 'Forward', rarity: 'Common',
    base: { spd: 74, sho: 55, pas: 50, def: 25, phy: 38 },
    skill: { name: 'Hare\u2019s Dash', type: 'counter', value: 0.08, description: '+8% accuracy on counter attacks.' },
    art: { species: 'hare', fur: '#a98660', belly: '#efe0c4', tunic: '#365a3a', trim: '#d6a84a', accessory: 'feather', expression: 'cheer' },
    flavor: 'Gone before the tavern door stops swinging.',
  },
  {
    id: 2, name: 'Hobnail Hogg', title: 'Barrel Bruiser', position: 'Midfielder', rarity: 'Common',
    base: { spd: 50, sho: 45, pas: 64, def: 52, phy: 62 },
    skill: { name: 'Iron Gut', type: 'stamina', value: 0.15, description: 'Tires 15% slower.' },
    art: { species: 'boar', fur: '#6b4a37', belly: '#b99572', tunic: '#4b4f6b', trim: '#d6a84a', accessory: 'scar', expression: 'grin' },
    flavor: 'Can run all night on one stale pie.',
  },
  {
    id: 3, name: 'Marigold Quill', title: 'Silver Tongue', position: 'Midfielder', rarity: 'Common',
    base: { spd: 54, sho: 42, pas: 68, def: 46, phy: 48 },
    skill: { name: 'Silver Tongue', type: 'pass', value: 0.06, description: '+6% pass success.' },
    art: { species: 'mouse', fur: '#a79a8e', belly: '#e8dccb', tunic: '#7a4a7e', trim: '#d6a84a', accessory: 'hood', expression: 'sly' },
    flavor: 'Talks the ball right onto a striker\u2019s boot.',
  },
  {
    id: 4, name: 'Grub Stonebrow', title: 'Cellar Warden', position: 'Defender', rarity: 'Common',
    base: { spd: 40, sho: 30, pas: 46, def: 66, phy: 64 },
    skill: { name: 'Stout Hide', type: 'tackle', value: 0.06, description: 'Opponent passes are 6% easier to disrupt.' },
    art: { species: 'badger', fur: '#4f4a48', belly: '#e9e2d6', tunic: '#5a3b25', trim: '#d6a84a', accessory: 'helm', expression: 'grumpy' },
    flavor: 'Nothing gets past the cellar door.',
  },
  {
    id: 5, name: 'Old Shellby', title: 'Slow but Certain', position: 'Goalkeeper', rarity: 'Common',
    base: { spd: 30, sho: 26, pas: 50, def: 62, phy: 70 },
    skill: { name: 'Shell Guard', type: 'save', value: 0.08, description: '+8% chance to save shots.' },
    art: { species: 'tortoise', fur: '#6f8a55', belly: '#d8cf9d', tunic: '#6b4a1f', trim: '#d6a84a', accessory: 'monocle', expression: 'smirk' },
    flavor: 'Has not moved from the goalmouth since spring.',
  },
  {
    id: 6, name: 'Sable Swiftclaw', title: 'Rooftop Ranger', position: 'Forward', rarity: 'Rare',
    base: { spd: 78, sho: 72, pas: 58, def: 30, phy: 48 },
    skill: { name: 'Pounce', type: 'counter', value: 0.12, description: '+12% accuracy on counter attacks.' },
    art: { species: 'cat', fur: '#2e2a33', belly: '#8d8794', tunic: '#1f5a5e', trim: '#e6c46a', accessory: 'eyepatch', expression: 'sly' },
    flavor: 'Lands on her feet and in the top corner.',
  },
  {
    id: 7, name: 'Maggie Glimmer', title: 'Thieving Magpie', position: 'Midfielder', rarity: 'Rare',
    base: { spd: 62, sho: 55, pas: 78, def: 50, phy: 52 },
    skill: { name: 'Glimmer Pass', type: 'pass', value: 0.1, description: '+10% pass success.' },
    art: { species: 'magpie', fur: '#23252b', belly: '#f1efe9', tunic: '#a4452c', trim: '#e6c46a', accessory: 'cape', expression: 'cheer' },
    flavor: 'Every pass shines a little too brightly to be honest.',
  },
  {
    id: 8, name: 'Brokk Ironhoof', title: 'Gate Breaker', position: 'Goalkeeper', rarity: 'Rare',
    base: { spd: 44, sho: 34, pas: 52, def: 76, phy: 74 },
    skill: { name: 'Horn Block', type: 'save', value: 0.1, description: '+10% chance to save shots.' },
    art: { species: 'ram', fur: '#d9cfba', belly: '#f1e8d3', tunic: '#44506b', trim: '#e6c46a', accessory: 'horns', expression: 'roar' },
    flavor: 'Headbutts the ball, the post, and the odd rumour.',
  },
  {
    id: 9, name: 'Cinder Whelp', title: 'Scorch of the Cellar', position: 'Forward', rarity: 'Epic',
    base: { spd: 76, sho: 84, pas: 60, def: 32, phy: 58 },
    skill: { name: 'Dragon Breath', type: 'shot', value: 0.12, description: '+12% shot accuracy.' },
    art: { species: 'drake', fur: '#b8432c', belly: '#f0c36a', tunic: '#2b2f3a', trim: '#f0d078', accessory: 'horns', expression: 'roar' },
    flavor: 'Burns the net and occasionally the keeper.',
  },
  {
    id: 10, name: 'Vesper Nightwing', title: 'Lady of the Late Hour', position: 'Midfielder', rarity: 'Epic',
    base: { spd: 72, sho: 62, pas: 84, def: 56, phy: 54 },
    skill: { name: 'Nightfall', type: 'clutch', value: 0.1, description: '+10% passing and shooting after the 60th minute.' },
    art: { species: 'bat', fur: '#4a3b5c', belly: '#bba7cf', tunic: '#2a2140', trim: '#f0d078', accessory: 'cape', expression: 'sly' },
    flavor: 'Gets stronger the closer it gets to closing time.',
  },
  {
    id: 11, name: 'Sir Gorm Goldmane', title: 'The Unbroken', position: 'Goalkeeper', rarity: 'Legendary',
    base: { spd: 60, sho: 58, pas: 70, def: 92, phy: 88 },
    skill: { name: 'Unbroken', type: 'save', value: 0.14, description: '+14% chance to save shots.' },
    art: { species: 'lion', fur: '#c48b3c', belly: '#ecd49b', tunic: '#7a1f2a', trim: '#f6dc86', accessory: 'crown', expression: 'roar' },
    flavor: 'The crown is for show. The wall is for keeps.',
  },
  {
    id: 12, name: 'Madame Hootguard', title: 'Keeper of Closing Time', position: 'Goalkeeper', rarity: 'Epic',
    base: { spd: 52, sho: 34, pas: 66, def: 84, phy: 72 },
    skill: { name: 'Last Orders', type: 'save', value: 0.12, description: '+12% chance to save shots.' },
    art: { species: 'owl', fur: '#5b4636', belly: '#ead9b8', tunic: '#263d5c', trim: '#f0d078', accessory: 'cape', expression: 'sly' },
    flavor: 'Sees every shot before the striker dreams it.',
  },
  {
    id: 13, name: 'Ember Reynard', title: 'Golden Bandit', position: 'Forward', rarity: 'Legendary',
    base: { spd: 88, sho: 90, pas: 76, def: 42, phy: 64 },
    skill: { name: 'Robin Shot', type: 'shot', value: 0.14, description: '+14% shot accuracy.' },
    art: { species: 'fox', fur: '#d06a2d', belly: '#ffe4b8', tunic: '#173d2c', trim: '#f6dc86', accessory: 'bandana', expression: 'grin' },
    flavor: 'Steals goals from rich defenses, gives hope to the tavern.',
  },
] satisfies readonly PlayerTemplate[])

export const getPlayerTemplate = (id: number): PlayerTemplate | undefined => PLAYER_TEMPLATES[id]
