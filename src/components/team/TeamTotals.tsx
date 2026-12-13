import { ATTR_KEYS, ATTR_LABEL } from '@/game/balance'
import type { Attributes } from '@/game/types'

/** Combined attributes of the five selected players. */
export function TeamTotals({ totals, count, max = 300 }: { totals: Attributes; count: number; max?: number }) {
  const overall = ATTR_KEYS.reduce((s, k) => s + totals[k], 0)
  return (
    <div className="panel-inner p-4" aria-label="Combined team attributes">
      <div className="mb-3 flex items-baseline justify-between">
        <div className="font-display text-xs font-extrabold tracking-widest text-gold">COMBINED ATTRIBUTES</div>
        <div className="text-xs text-parchment/60">{count}/5 players</div>
      </div>
      <div className="space-y-2">
        {ATTR_KEYS.map((k) => (
          <div key={k} className="flex items-center gap-3">
            <span className="w-9 text-xs font-bold tracking-wider text-parchment/70">{ATTR_LABEL[k]}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/60">
              <div className="h-full rounded-full bg-gradient-to-r from-gold-dim to-gold-hi transition-[width] duration-300" style={{ width: `${Math.min(100, (totals[k] / max) * 100)}%` }} />
            </div>
            <span className="w-9 text-right font-bold tabular-nums text-cream">{totals[k]}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-gold/15 pt-2 text-sm">
        <span className="text-parchment/70">Total</span>
        <span className="font-display text-lg font-black text-gold-hi">{overall}</span>
      </div>
    </div>
  )
}
