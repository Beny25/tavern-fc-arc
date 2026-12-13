import { Flame, Repeat, Shield, Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import { CharacterArt } from '@/components/art/CharacterArt'
import type { LevelInfo } from '@/game/progression'
import type { CoachStyle, CoachTemplate, Rarity } from '@/game/types'
import { cn } from '@/lib/cn'
import { CardFrame, type CardSize } from './CardFrame'
import { RarityPips, XpBar } from './PlayerCard'
import { RARITY_STYLE } from './rarity'

export const STYLE_ICON: Record<CoachStyle, typeof Zap> = {
  'Counter Attack': Zap, 'Defensive Wall': Shield, Possession: Repeat, 'High Press': Flame,
}

interface Props {
  template: CoachTemplate
  rarity?: Rarity
  level?: number
  levelInfo?: LevelInfo
  size?: CardSize
  selected?: boolean
  locked?: boolean
  disabled?: boolean
  onClick?: () => void
  corner?: ReactNode
  /** Small status line over the art (e.g. "Collectible only"). */
  note?: string
  className?: string
  premium?: boolean
}

export function CoachCard({
  template: t, rarity = t.rarity, level = 1, levelInfo, size = 'md', selected, locked, disabled, onClick, corner, note, className, premium,
}: Props) {
  const r = RARITY_STYLE[rarity]
  const Icon = STYLE_ICON[t.style]
  const small = size === 'xs' || size === 'sm'
  return (
    <CardFrame
      rarity={rarity} size={size} selected={selected} locked={locked} disabled={disabled} onClick={onClick} className={className}
      label={`${t.name}, ${rarity} coach, ${t.style}, level ${level}`}
    >
      <div className="relative flex min-h-0 flex-[1_1_0] items-end justify-center" style={{ background: r.artBg }}>
        {premium && <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_20%,rgba(255,215,120,.35)_45%,transparent_65%)]" />}
        <CharacterArt art={t.art} className="h-[102%] w-auto translate-y-[2%]" />
        {premium && <div className="absolute bottom-1.5 left-1.5 rounded bg-gold px-1.5 py-0.5 text-[9px] font-black tracking-wider text-ink">PREMIUM NFT</div>}
        <div className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 font-display text-[10px] font-extrabold tracking-wider text-gold-hi">LV {level}</div>
        <div className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md bg-gold/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-ink">Coach</div>
        {corner && <div className="absolute bottom-1.5 right-1.5">{corner}</div>}
        {note && <div className="absolute bottom-1.5 left-1.5 rounded bg-ember/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink">{note}</div>}
      </div>
      <div className="border-y px-2 py-1 text-center" style={{ borderColor: r.color + '88', background: 'linear-gradient(180deg,#2b1d12,#150e09)' }}>
        <div className={cn('truncate font-display font-extrabold leading-tight text-cream', small ? 'text-[11px]' : 'text-[14px]')}>{t.name}</div>
        {!small && <div className="truncate text-[11px] italic text-parchment/70">{t.title}</div>}
      </div>
      <div className="flex flex-col gap-1 bg-[#0f0a06] px-2 py-1.5">
        <div className="flex items-center gap-1 text-gold-hi">
          <Icon size={small ? 11 : 13} aria-hidden />
          <span className={cn('font-display font-bold uppercase tracking-wider', small ? 'text-[9px]' : 'text-[11px]')}>{t.style}</span>
        </div>
        {!small && <p className="line-clamp-3 text-[11px] leading-snug text-parchment/80">{t.passive}</p>}
        <RarityPips rarity={rarity} />
      </div>
      {levelInfo && <XpBar info={levelInfo} className="rounded-none" />}
    </CardFrame>
  )
}
