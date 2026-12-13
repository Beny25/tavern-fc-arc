import { Compass, Hand, Shield, Sword } from 'lucide-react'
import type { ReactNode } from 'react'
import { CharacterArt } from '@/components/art/CharacterArt'
import { ATTR_KEYS, ATTR_LABEL } from '@/game/balance'
import type { LevelInfo } from '@/game/progression'
import type { Attributes, PlayerTemplate, Position, Rarity } from '@/game/types'
import { cn } from '@/lib/cn'
import { CardFrame, type CardSize } from './CardFrame'
import { RARITY_STYLE } from './rarity'

export const POSITION_ICON: Record<Position, typeof Sword> = { Goalkeeper: Hand, Forward: Sword, Midfielder: Compass, Defender: Shield }
export const POSITION_SHORT: Record<Position, string> = { Goalkeeper: 'GK', Forward: 'FWD', Midfielder: 'MID', Defender: 'DEF' }

export function RarityPips({ rarity, className }: { rarity: Rarity; className?: string }) {
  const s = RARITY_STYLE[rarity]
  return (
    <span className={cn('inline-flex items-center gap-[3px]', className)} aria-label={rarity}>
      {Array.from({ length: 4 }, (_, i) => (
        <span
          key={i}
          className="h-[7px] w-[7px] rotate-45 rounded-[1px]"
          style={{ background: i < s.pips ? s.color : 'rgba(255,255,255,0.12)', boxShadow: i < s.pips ? `0 0 6px ${s.glow}` : undefined }}
        />
      ))}
    </span>
  )
}

export function XpBar({ info, className }: { info: LevelInfo; className?: string }) {
  const pct = info.maxed ? 100 : Math.round((info.xpInto / info.xpNeeded) * 100)
  return (
    <div className={cn('h-[5px] w-full overflow-hidden rounded-full bg-black/60', className)} title={info.maxed ? 'Max level' : `${info.xpInto}/${info.xpNeeded} XP`}>
      <div className="h-full rounded-full bg-gradient-to-r from-gold-dim to-gold-hi" style={{ width: `${pct}%` }} />
    </div>
  )
}

interface Props {
  template: PlayerTemplate
  /** Rarity from the card record (onchain). Defaults to the catalog rarity. */
  rarity?: Rarity
  level?: number
  levelInfo?: LevelInfo
  attrs?: Attributes
  size?: CardSize
  selected?: boolean
  locked?: boolean
  disabled?: boolean
  onClick?: () => void
  corner?: ReactNode
  /** Small status line over the art (e.g. "Out of position"). */
  note?: string
  className?: string
  premium?: boolean
}

export function PlayerCard({
  template: t, rarity = t.rarity, level = 1, levelInfo, attrs = t.base, size = 'md', selected, locked, disabled, onClick, corner, note, className, premium,
}: Props) {
  const r = RARITY_STYLE[rarity]
  const Icon = POSITION_ICON[t.position]
  const small = size === 'xs' || size === 'sm'
  const best = Math.max(...ATTR_KEYS.map((k) => attrs[k]))
  return (
    <CardFrame
      rarity={rarity} size={size} selected={selected} locked={locked} disabled={disabled} onClick={onClick} className={className}
      label={`${t.name}, ${rarity} ${t.position}, level ${level}`}
    >
      <div className="relative flex min-h-0 flex-[1_1_0] items-end justify-center" style={{ background: r.artBg }}>
        {premium && <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_20%,rgba(255,215,120,.35)_45%,transparent_65%)] bg-[length:220%_100%] animate-pulse" />}
        <CharacterArt art={t.art} className="h-[102%] w-auto translate-y-[2%] drop-shadow-[0_0_12px_rgba(240,208,120,.55)]" />
        {premium && <div className="absolute bottom-1.5 left-1.5 rounded bg-gold px-1.5 py-0.5 text-[9px] font-black tracking-wider text-ink">PREMIUM NFT</div>}
        <div className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 font-display text-[10px] font-extrabold tracking-wider text-gold-hi">
          LV {level}
        </div>
        <div className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-parchment">
          <Icon size={11} aria-hidden /> {small ? POSITION_SHORT[t.position] : t.position}
        </div>
        {corner && <div className="absolute bottom-1.5 right-1.5">{corner}</div>}
        {note && <div className="absolute bottom-1.5 left-1.5 rounded bg-ember/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink">{note}</div>}
      </div>
      <div className="relative -mt-px border-y px-2 py-1 text-center" style={{ borderColor: r.color + '88', background: 'linear-gradient(180deg,#2b1d12,#150e09)' }}>
        <div className={cn('truncate font-display font-extrabold leading-tight text-cream', small ? 'text-[11px]' : 'text-[14px]')}>{t.name}</div>
        {!small && <div className="truncate text-[11px] italic text-parchment/70">{t.title}</div>}
      </div>
      <div className="grid grid-cols-5 gap-px bg-black/60 px-1 py-1" style={{ background: '#0f0a06' }}>
        {ATTR_KEYS.map((k) => {
          const gain = attrs[k] - t.base[k]
          return (
            <div key={k} className="flex flex-col items-center leading-none">
              <span className={cn('font-bold tabular-nums', small ? 'text-[12px]' : 'text-[15px]', attrs[k] === best ? 'text-gold-hi' : 'text-cream')}>{attrs[k]}</span>
              <span className="mt-[2px] text-[8px] font-bold tracking-wider text-parchment/60">{ATTR_LABEL[k]}</span>
              {gain > 0 && !small && <span className="text-[8px] font-bold text-moss">+{gain}</span>}
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-1 bg-[#0f0a06] px-2 pb-1.5 pt-0.5">
        <RarityPips rarity={rarity} />
        {!small && <span className="truncate text-[10px] font-bold text-gold">{t.skill.name}</span>}
      </div>
      {levelInfo && <XpBar info={levelInfo} className="rounded-none" />}
    </CardFrame>
  )
}
