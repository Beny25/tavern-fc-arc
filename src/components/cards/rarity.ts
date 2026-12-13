import type { Rarity } from '@/game/types'

export interface RarityStyle {
  color: string
  frame: string
  glow: string
  artBg: string
  pips: number
}

export const RARITY_STYLE: Record<Rarity, RarityStyle> = {
  Common: {
    color: '#c58c55',
    frame: 'linear-gradient(145deg, #d9a56b 0%, #7a4d27 45%, #b9834f 100%)',
    glow: 'rgba(197,140,85,0.25)',
    artBg: 'radial-gradient(ellipse at 50% 85%, #6b4a2c 0%, #2e1f13 70%)',
    pips: 1,
  },
  Rare: {
    color: '#79b4dc',
    frame: 'linear-gradient(145deg, #cfe7f6 0%, #4d7e9f 45%, #a9d0e8 100%)',
    glow: 'rgba(121,180,220,0.35)',
    artBg: 'radial-gradient(ellipse at 50% 85%, #2f5a78 0%, #14222d 70%)',
    pips: 2,
  },
  Epic: {
    color: '#b385e6',
    frame: 'linear-gradient(145deg, #e0c6ff 0%, #744a9e 45%, #c49bec 100%)',
    glow: 'rgba(179,133,230,0.4)',
    artBg: 'radial-gradient(ellipse at 50% 85%, #5a3b80 0%, #1d1230 70%)',
    pips: 3,
  },
  Legendary: {
    color: '#f6dc86',
    frame: 'linear-gradient(145deg, #fff0b0 0%, #b88a25 45%, #f6dc86 100%)',
    glow: 'rgba(246,220,134,0.5)',
    artBg: 'radial-gradient(ellipse at 50% 85%, #9a6b1c 0%, #2c1d08 70%)',
    pips: 4,
  },
}
