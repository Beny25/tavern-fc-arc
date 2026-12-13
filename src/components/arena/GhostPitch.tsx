import { memo, useEffect, useMemo, useState } from 'react'
import { CharacterArt } from '@/components/art/CharacterArt'
import { PLAYER_TEMPLATES } from '@/game/data/players'
import type { BattleOutcome } from '@/game/battle'
import { pitchFrame, PITCH_STEPS } from '@/game/pitchReplay'

const SLOT = ['GK', 'DEF', 'MID', 'MID', 'FWD']

interface Props {
  outcome: BattleOutcome
  homeTemplates: readonly number[]
  awayTemplates: readonly number[]
  homeName: string
  awayName: string
  /** Rounds already shown (0 = pre-kickoff lineups, 10 = full time). */
  shownRounds: number
  playing: boolean
}

/**
 * Lightweight moving 5v5 pitch: pure CSS transforms (no framer-motion, no
 * canvas), player portraits from CharacterArt, ball passing DEF -> MID -> FWD
 * then shooting. Frames are deterministic from the locked outcome; the
 * animation only replays the result, it never decides it.
 */
export const GhostPitch = memo(function GhostPitch({ outcome, homeTemplates, awayTemplates, homeName, awayName, shownRounds, playing }: Props) {
  const [step, setStep] = useState(0)
  const [reduced] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => { setStep(0) }, [shownRounds])
  useEffect(() => {
    if (!playing || reduced || shownRounds >= outcome.rounds.length) return
    const t = setInterval(() => setStep((s) => Math.min(PITCH_STEPS - 1, s + 1)), 560)
    return () => clearInterval(t)
  }, [playing, reduced, shownRounds, outcome.rounds.length])

  const done = shownRounds >= outcome.rounds.length
  const frame = useMemo(
    () => pitchFrame(outcome, done ? outcome.rounds.length - 1 : shownRounds, done || reduced ? PITCH_STEPS - 1 : step),
    [outcome, shownRounds, step, done, reduced],
  )
  const templates = { home: homeTemplates, away: awayTemplates }
  const label = done ? 'Full time'
    : shownRounds === 0 && !playing ? 'Lineups ready — kick off to play the replay'
    : frame.action === 'goal' ? `GOAL for ${frame.scorerSide === 'home' ? homeName : awayName}!`
    : frame.action === 'save' ? 'Shot saved by the keeper!'
    : frame.action === 'block' ? 'Shot blocked!'
    : frame.action === 'shoot' ? `${frame.attackSide === 'home' ? homeName : awayName} shoot…`
    : `${frame.attackSide === 'home' ? homeName : awayName} passing…`

  return (
    <div>
      <div
        className="relative h-[230px] w-full overflow-hidden rounded-xl border border-gold/40 sm:h-[280px]"
        style={{ background: 'repeating-linear-gradient(90deg,#1e3a22 0 12.5%,#1a321e 12.5% 25%)', boxShadow: 'inset 0 0 50px rgba(0,0,0,.7)' }}
        role="img"
        aria-label={`Animated 5 versus 5 pitch replay. ${label}`}
      >
        <div className="pointer-events-none absolute inset-2 rounded-lg border border-parchment/25" />
        <div className="pointer-events-none absolute bottom-2 left-1/2 top-2 w-px bg-parchment/25" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-parchment/25" />
        <div className="pointer-events-none absolute bottom-[30%] left-2 top-[30%] w-9 rounded-r-lg border border-l-0 border-parchment/25" />
        <div className="pointer-events-none absolute bottom-[30%] right-2 top-[30%] w-9 rounded-l-lg border border-r-0 border-parchment/25" />
        <div className="pointer-events-none absolute left-2 top-2 max-w-[42%] truncate rounded bg-black/55 px-2 py-0.5 text-[11px] font-extrabold text-gold-hi">{homeName}</div>
        <div className="pointer-events-none absolute right-2 top-2 max-w-[42%] truncate rounded bg-black/55 px-2 py-0.5 text-[11px] font-extrabold text-[#f0a49a]">{awayName}</div>

        {frame.tokens.map((t) => {
          const tpl = PLAYER_TEMPLATES[templates[t.side][t.slot]]
          return (
            <div
              key={t.id}
              className="absolute left-0 top-0 flex w-11 flex-col items-center will-change-transform sm:w-12"
              style={{
                transform: 'translate(-50%,-50%)',
                left: `${t.x}%`, top: `${t.y}%`,
                transition: reduced ? 'none' : 'left .55s ease-in-out, top .55s ease-in-out',
                zIndex: t.active ? 3 : 2,
              }}
            >
              <div
                className="relative h-9 w-9 overflow-hidden rounded-full border-[3px] bg-oak sm:h-10 sm:w-10"
                style={{
                  borderColor: t.side === 'home' ? '#f0d078' : '#c4473a',
                  boxShadow: t.active ? '0 0 14px 3px rgba(240,208,120,.65)' : '0 2px 5px rgba(0,0,0,.6)',
                  transform: t.active && !reduced ? 'scale(1.14)' : 'scale(1)',
                  transition: reduced ? 'none' : 'transform .3s ease',
                }}
              >
                {tpl && <CharacterArt art={tpl.art} className="absolute left-1/2 top-[4%] h-[145%] w-auto -translate-x-1/2" />}
              </div>
              <div className="mt-0.5 w-[140%] truncate text-center text-[9px] font-bold leading-tight text-cream [text-shadow:0_1px_2px_#000]">
                {SLOT[t.slot]} {tpl?.name.split(' ')[0]}
              </div>
            </div>
          )
        })}

        <div
          aria-hidden
          className="absolute h-3.5 w-3.5 rounded-full border-2 border-ink bg-cream shadow-[0_2px_6px_rgba(0,0,0,.8)] will-change-transform"
          style={{
            left: `${frame.ball.x}%`, top: `${frame.ball.y}%`,
            transform: 'translate(-50%,-50%)',
            transition: reduced ? 'none' : 'left .5s ease-in-out, top .5s ease-in-out',
            zIndex: 4,
          }}
        />
        {frame.action === 'goal' && (playing || done) && (
          <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-black/35">
            <span className="gold-text font-display text-4xl font-black tracking-widest sm:text-6xl">GOAL!</span>
          </div>
        )}
      </div>
      <p className="mt-1.5 text-center text-xs font-bold tracking-wide text-parchment/70" aria-live="polite">{label}</p>
    </div>
  )
})
