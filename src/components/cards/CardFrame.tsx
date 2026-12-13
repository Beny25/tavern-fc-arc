import { motion } from 'framer-motion'
import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { Rarity } from '@/game/types'
import { RARITY_STYLE } from './rarity'

export type CardSize = 'xs' | 'sm' | 'md' | 'lg'

export const SIZE_CLASS: Record<CardSize, string> = {
  xs: 'w-[104px]',
  sm: 'w-[138px]',
  md: 'w-[188px]',
  lg: 'w-[250px]',
}

interface Props {
  rarity: Rarity
  size: CardSize
  selected?: boolean
  locked?: boolean
  disabled?: boolean
  onClick?: () => void
  label: string
  children: ReactNode
  className?: string
}

/** Collectible frame shared by Player and Coach cards: rarity border, hover lift, selection ring. */
export function CardFrame({ rarity, size, selected, locked, disabled, onClick, label, children, className }: Props) {
  const r = RARITY_STYLE[rarity]
  const interactive = !!onClick && !disabled
  const Tag = onClick ? motion.button : motion.div
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={interactive ? onClick : undefined}
      disabled={onClick ? disabled : undefined}
      aria-label={label}
      aria-pressed={onClick && selected !== undefined ? selected : undefined}
      whileHover={interactive ? { y: -6, scale: 1.03 } : undefined}
      whileTap={interactive ? { scale: 0.98 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      className={cn(
        'relative aspect-[5/7] shrink-0 rounded-[14px] p-[4px] text-left shadow-card select-none',
        SIZE_CLASS[size],
        onClick && 'cursor-pointer',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      style={{
        background: r.frame,
        boxShadow: selected
          ? `0 0 0 3px #f0d078, 0 0 28px 2px ${r.glow}, 0 16px 30px -10px rgba(0,0,0,0.9)`
          : `0 0 18px -6px ${r.glow}, 0 14px 30px -10px rgba(0,0,0,0.85)`,
      }}
    >
      <div className={cn('relative flex h-full w-full flex-col overflow-hidden rounded-[10px] bg-coal', locked && 'grayscale')}>
        {children}
        {rarity === 'Legendary' && !locked && (
          <div className="legendary-shine pointer-events-none absolute inset-0 animate-shimmer mix-blend-screen" />
        )}
      </div>
      {locked && (
        <div className="absolute inset-[4px] flex items-center justify-center rounded-[10px] bg-black/55">
          <div className="flex flex-col items-center gap-1 text-parchment/80">
            <Lock size={size === 'xs' ? 16 : 24} />
            {size !== 'xs' && <span className="font-display text-[10px] tracking-widest">NOT OWNED</span>}
          </div>
        </div>
      )}
    </Tag>
  )
}
