import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('animate-spin', className)} aria-hidden />
}

export function EmptyState({ title, body, action, icon }: { title: string; body: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="panel mx-auto flex max-w-lg flex-col items-center gap-3 px-6 py-10 text-center">
      {icon && <div className="text-gold-hi">{icon}</div>}
      <h2 className="font-display text-xl font-extrabold text-cream">{title}</h2>
      <p className="text-pretty text-parchment/75">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg border border-blood/60 bg-blood/15 px-3 py-2 text-sm text-[#f3b9b0]">
      {children}
    </div>
  )
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="gold-text text-balance font-display text-2xl font-black tracking-wide sm:text-3xl">{children}</h1>
      {sub && <p className="mt-1 max-w-2xl text-pretty text-parchment/70">{sub}</p>}
    </div>
  )
}

export function Chip({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'min-h-[40px] rounded-full border px-4 font-display text-xs font-bold tracking-wider transition-colors',
        active ? 'border-gold-hi bg-gold/20 text-gold-hi' : 'border-gold/25 text-parchment/70 hover:border-gold/60 hover:text-cream',
      )}
    >
      {children}
    </button>
  )
}
