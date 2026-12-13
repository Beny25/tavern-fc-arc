import { useCallback, useEffect, useRef, useState } from 'react'
import type { EventType, MatchEvent } from '@/game/engine/types'

/** Presentation pacing: how long each event type lingers, relative to the others. */
const WEIGHT: Record<EventType, number> = {
  kickoff: 1.2, pass: 0.75, intercept: 1, tackle: 1, shot: 1.15, save: 1.7, miss: 1.3, block: 1.3, goal: 3.4, halftime: 1.6, fulltime: 1.2,
}

export const MATCH_TARGET_MS = 45_000

export function scheduleEvents(events: readonly MatchEvent[], totalMs = MATCH_TARGET_MS): number[] {
  const total = events.reduce((s, e) => s + WEIGHT[e.type], 0) || 1
  const times: number[] = []
  let acc = 0
  for (const e of events) {
    times.push((acc / total) * totalMs)
    acc += WEIGHT[e.type]
  }
  return times
}

/** Replays a finished simulation in real time. No input needed; `skip` jumps to the end. */
export function usePlayback(events: readonly MatchEvent[] | null, onDone: () => void, totalMs = MATCH_TARGET_MS) {
  const [index, setIndex] = useState(-1)
  const [done, setDone] = useState(false)
  const doneRef = useRef(onDone)
  const skipRef = useRef(false)

  useEffect(() => {
    doneRef.current = onDone
  })

  useEffect(() => {
    if (!events || events.length === 0) return
    const times = scheduleEvents(events, totalMs)
    const loop = { raf: 0, finished: false }
    const start = performance.now()
    skipRef.current = false
    const finish = () => {
      if (loop.finished) return
      loop.finished = true
      setIndex(events.length - 1)
      setDone(true)
      doneRef.current()
    }
    const tick = (now: number) => {
      if (skipRef.current) return finish()
      const elapsed = now - start
      let i = -1
      while (i + 1 < events.length && times[i + 1] <= elapsed) i++
      setIndex((prev) => (prev === i ? prev : i))
      if (elapsed >= totalMs) return finish()
      loop.raf = requestAnimationFrame(tick)
    }
    loop.raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(loop.raf)
  }, [events, totalMs])

  const skip = useCallback(() => {
    skipRef.current = true
  }, [])

  return { index, done, skip }
}
