import { Shield } from 'lucide-react'
import { cn } from '@/lib/cn'
import { SIZE_CLASS, type CardSize } from './CardFrame'

/** Face-down card used by the starter pack reveal. */
export function CardBack({ size = 'md', className }: { size?: CardSize; className?: string }) {
  return (
    <div
      className={cn('relative aspect-[5/7] rounded-[14px] p-[4px] shadow-card', SIZE_CLASS[size], className)}
      style={{ background: 'linear-gradient(145deg,#f0d078,#8a6d2e 50%,#c9a24a)' }}
      aria-hidden
    >
      <div
        className="flex h-full w-full items-center justify-center rounded-[10px]"
        style={{
          background:
            'repeating-linear-gradient(45deg, rgba(201,162,74,0.12) 0 6px, transparent 6px 12px), radial-gradient(circle at 50% 40%, #3d2916, #120d09 75%)',
        }}
      >
        <div className="flex h-[52%] aspect-square items-center justify-center rounded-full border-2 border-gold/70 bg-black/40">
          <Shield className="text-gold-hi" size={size === 'xs' ? 20 : 34} />
        </div>
      </div>
    </div>
  )
}
