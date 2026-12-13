import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CharacterArt } from '@/components/art/CharacterArt'
import { getPlayerTemplate } from '@/game/data/players'
import type { MatchEvent, MatchResult } from '@/game/engine/types'
import type { Side } from '@/game/types'
import { cn } from '@/lib/cn'
import { SLOT_XY } from '@/components/team/LineupPitch'

interface Token {
  id: string
  side: Side
  name: string
  baseX: number
  baseY: number
}

const ZONE_PUSH = { own: 0.02, mid: 0.1, final: 0.2, goal: 0.27 } as const

function buildTokens(match: MatchResult): Token[] {
  const out: Token[] = []
  for (const side of ['home', 'away'] as const) {
    const team = match[side]
    const xy = SLOT_XY[team.formation]
    team.players.forEach((p, i) => {
      // depth 0..1 within the team's own half; away mirrors horizontally
      const depth = xy[i].x / 100
      const x = 0.05 + depth * 0.4
      out.push({ id: p.id, side, name: p.name, baseX: side === 'home' ? x : 1 - x, baseY: xy[i].y / 100 })
    })
  }
  return out
}

interface Props {
  match: MatchResult
  event: MatchEvent | undefined
  /** Instance id -> template id for the human side. */
  templateOf: (id: string) => number | null
}

export function PitchView({ match, event, templateOf }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 640, h: 340 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const tokens = useMemo(() => buildTokens(match), [match])
  const tokenSize = size.w < 520 ? 46 : 62

  const pos = (t: Token): { x: number; y: number } => {
    let nx = t.baseX
    if (event) {
      const dir = t.side === 'home' ? 1 : -1
      const attacking = event.attackSide === t.side
      const push = attacking ? ZONE_PUSH[event.zone] : -0.02
      nx = Math.min(0.94, Math.max(0.06, t.baseX + dir * push))
    }
    return { x: nx * size.w - tokenSize / 2, y: t.baseY * size.h - tokenSize / 2 }
  }

  const ball = useMemo(() => {
    const centre = { x: 0.5 * size.w, y: 0.5 * size.h }
    if (!event) return centre
    if (event.type === 'goal') {
      return { x: (event.attackSide === 'home' ? 0.975 : 0.025) * size.w, y: 0.5 * size.h }
    }
    const focus = event.type === 'pass' ? (event.targetId ?? event.actorId) : event.actorId
    const tok = tokens.find((t) => t.id === focus)
    if (!tok) return centre
    const p = pos(tok)
    return { x: p.x + tokenSize / 2 + (tok.side === 'home' ? 20 : -20), y: p.y + tokenSize / 2 + 18 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, tokens, size, tokenSize])

  const active = new Set([event?.actorId, event?.targetId])
  return (
    <div
      ref={ref}
      className="relative h-[250px] w-full overflow-hidden rounded-2xl border border-gold/40 sm:h-[340px]"
      style={{ background: 'repeating-linear-gradient(90deg, #1e3a22 0 12.5%, #1a321e 12.5% 25%)', boxShadow: 'inset 0 0 70px rgba(0,0,0,0.75)' }}
      role="img"
      aria-label="Match pitch"
    >
      <div className="pointer-events-none absolute inset-2 rounded-lg border border-parchment/25" />
      <div className="pointer-events-none absolute bottom-2 left-1/2 top-2 w-px bg-parchment/25" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-parchment/25" />
      <div className="pointer-events-none absolute bottom-[28%] left-2 top-[28%] w-12 rounded-r-lg border border-l-0 border-parchment/25" />
      <div className="pointer-events-none absolute bottom-[28%] right-2 top-[28%] w-12 rounded-l-lg border border-r-0 border-parchment/25" />

      {tokens.map((t) => {
        const p = pos(t)
        const tpl = templateOf(t.id)
        const template = tpl != null ? getPlayerTemplate(tpl) : undefined
        const stam = event?.stamina[t.id] ?? 100
        const isActive = active.has(t.id)
        return (
          <motion.div
            key={t.id}
            className="absolute left-0 top-0 flex flex-col items-center"
            style={{ width: tokenSize }}
            animate={{ x: p.x, y: p.y, scale: isActive ? 1.14 : 1 }}
            transition={{ type: 'spring', stiffness: 90, damping: 16 }}
          >
            <div
              className={cn('relative overflow-hidden rounded-full border-[3px] bg-oak', isActive && 'shadow-[0_0_16px_4px_rgba(240,208,120,0.6)]')}
              style={{ width: tokenSize, height: tokenSize, borderColor: t.side === 'home' ? '#f0d078' : '#c4473a' }}
            >
              {template && <CharacterArt art={template.art} className="absolute left-1/2 top-[6%] h-[140%] w-auto -translate-x-1/2" />}
            </div>
            <div className="mt-0.5 w-[130%] truncate text-center text-[10px] font-bold leading-tight text-cream [text-shadow:0_1px_2px_#000] sm:text-[11px]">{t.name.split(' ')[0]}</div>
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-black/70" title={`Stamina ${stam}%`}>
              <div className="h-full" style={{ width: `${stam}%`, background: stam > 55 ? '#8bbf62' : stam > 30 ? '#e0a63c' : '#c4473a' }} />
            </div>
          </motion.div>
        )
      })}

      <motion.div
        className="absolute left-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-ink bg-cream shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
        animate={{ x: ball.x - 7, y: ball.y - 7 }}
        transition={{ type: 'spring', stiffness: 140, damping: 18 }}
      />

      <AnimatePresence>
        {event?.type === 'goal' && (
          <motion.div
            key={`goal-${event.id}`}
            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0.4, rotate: -6 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              className="gold-text font-display text-5xl font-black tracking-widest sm:text-7xl"
            >
              GOAL!
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
