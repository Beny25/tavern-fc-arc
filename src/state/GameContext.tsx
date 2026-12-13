import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccount } from 'wagmi'
import type { Address } from 'viem'
import type { MatchResult } from '@/game/engine/types'
import { computeRewards, managerLevel, type MatchRewards } from '@/game/rewards'
import { levelInfo, type LevelInfo } from '@/game/progression'
import { RARITY_MAX_LEVEL } from '@/game/balance'
import type { FormationId, OwnedCard } from '@/game/types'
import { DEMO_STARTER, useOnchainRoster, type Roster } from '@/hooks/useRoster'
import { CARDS_ADDRESS } from '@/lib/contract'
import { MODE_KEY, loadProgress, saveProgress, type Progress } from './storage'

export type View = 'home' | 'collection' | 'starter' | 'team' | 'arena' | 'results' | 'marketplace'
export type Mode = 'wallet' | 'demo'

export interface FinishedMatch {
  match: MatchResult
  rewards: MatchRewards
  managerLevelBefore: number
  managerLevelAfter: number
}

interface GameValue {
  mode: Mode
  setMode: (m: Mode) => void
  address?: Address
  roster: Roster
  cardById: Map<string, OwnedCard>
  progress: Progress
  manager: { level: number; xp: number; xpInto: number; xpNeeded: number }
  levelOf: (card: OwnedCard) => LevelInfo
  view: View
  navigate: (v: View) => void
  setFormation: (f: FormationId) => void
  togglePlayer: (id: string) => void
  setCoach: (id: string | null) => void
  claimDemoStarter: () => void
  resetDemo: () => void
  finished: FinishedMatch | null
  finishMatch: (match: MatchResult, entries: { instanceId: string }[]) => FinishedMatch
}

const Ctx = createContext<GameValue | null>(null)

export function useGame(): GameValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useGame must be used inside GameProvider')
  return v
}

export function GameProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount()
  const [mode, setModeState] = useState<Mode>(() => (localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'wallet'))
  const [view, setView] = useState<View>('home')
  const [finished, setFinished] = useState<FinishedMatch | null>(null)

  const ownerKey = mode === 'demo' ? 'demo' : address && CARDS_ADDRESS ? `onchain:${CARDS_ADDRESS.toLowerCase()}:${address.toLowerCase()}` : null
  const [store, setStore] = useState(() => ({ key: ownerKey, progress: loadProgress(ownerKey) }))
  if (store.key !== ownerKey) setStore({ key: ownerKey, progress: loadProgress(ownerKey) })
  const progress = store.key === ownerKey ? store.progress : loadProgress(ownerKey)

  const update = useCallback((fn: (p: Progress) => Progress) => {
    setStore((s) => {
      const next = fn(s.progress)
      saveProgress(s.key, next)
      return { key: s.key, progress: next }
    })
  }, [])

  const onchain = useOnchainRoster(address, mode === 'wallet')
  const roster: Roster = useMemo(
    () =>
      mode === 'demo'
        ? { cards: progress.demoClaimed ? DEMO_STARTER : [], claimed: progress.demoClaimed, status: 'ready', refetch: () => Promise.resolve(true) }
        : onchain,
    [mode, progress.demoClaimed, onchain],
  )
  const cardById = useMemo(() => new Map(roster.cards.map((c) => [c.instanceId, c])), [roster.cards])

  // Selections for cards the wallet no longer holds are ignored (never shown, never sent to a match).
  // Premium cards are optional collectible/tradable extras only — never
  // fielded in the team/Arena (the contract also reverts them in
  // saveGhostTeam), so any stale premium selection is dropped here too.
  const cleanTeam = useCallback(
    (team: Progress['team']): Progress['team'] => {
      if (roster.status !== 'ready') return team
      const players = team.players.filter((id) => {
        const c = cardById.get(id)
        return c?.kind === 'player' && !c.premium
      })
      const coachCard = team.coach ? cardById.get(team.coach) : undefined
      const coach = coachCard?.kind === 'coach' && !coachCard.premium ? team.coach : null
      return { ...team, players, coach }
    },
    [roster.status, cardById],
  )
  const view_progress = useMemo<Progress>(() => ({ ...progress, team: cleanTeam(progress.team) }), [progress, cleanTeam])

  const levelOf = useCallback(
    (card: OwnedCard): LevelInfo => {
      // Player levels are onchain (soulbound points); coach XP stays local.
      if (card.kind === 'player' && card.source === 'onchain' && card.level) {
        const maxLevel = RARITY_MAX_LEVEL[card.rarity]
        const level = Math.min(card.level, maxLevel)
        return { level, xpInto: 0, xpNeeded: 0, maxed: level >= maxLevel, maxLevel }
      }
      return levelInfo(progress.cardXp[card.instanceId] ?? 0, card.rarity)
    },
    [progress.cardXp],
  )

  const manager = useMemo(() => {
    const level = managerLevel(progress.managerXp)
    return { level, xp: progress.managerXp, xpInto: progress.managerXp % 150, xpNeeded: 150 }
  }, [progress.managerXp])

  const setMode = useCallback((m: Mode) => {
    localStorage.setItem(MODE_KEY, m)
    setModeState(m)
    setView('home')
    setFinished(null)
  }, [])

  const togglePlayer = useCallback((id: string) => {
    if (cardById.get(id)?.premium) return // collectible only, never fielded
    update((p) => {
      const team = cleanTeam(p.team)
      if (team.players.includes(id)) return { ...p, team: { ...team, players: team.players.filter((x) => x !== id) } }
      if (team.players.length >= 5) return { ...p, team }
      return { ...p, team: { ...team, players: [...team.players, id] } }
    })
  }, [update, cleanTeam, cardById])

  const finishMatch = useCallback((match: MatchResult, entries: { instanceId: string }[]): FinishedMatch => {
    const inputs = entries.flatMap((e) => {
      const c = cardById.get(e.instanceId)
      return c ? [{ instanceId: c.instanceId, kind: c.kind, templateId: c.templateId, rarity: c.rarity, xpBefore: progress.cardXp[c.instanceId] ?? 0 }] : []
    })
    const rewards = computeRewards(match, inputs)
    const before = managerLevel(progress.managerXp)
    const after = managerLevel(progress.managerXp + rewards.managerXp)
    update((p) => {
      const cardXp = { ...p.cardXp }
      for (const r of rewards.rewards) cardXp[r.instanceId] = r.xpAfter
      const rec = { ...p.record }
      if (rewards.outcome === 'win') rec.wins++
      else if (rewards.outcome === 'draw') rec.draws++
      else rec.losses++
      rec.goalsFor += match.score.home
      rec.goalsAgainst += match.score.away
      return { ...p, cardXp, record: rec, managerXp: p.managerXp + rewards.managerXp }
    })
    const done = { match, rewards, managerLevelBefore: before, managerLevelAfter: after }
    setFinished(done)
    return done
  }, [cardById, progress.cardXp, progress.managerXp, update])

  const claimedRef = useRef(false)
  const value: GameValue = {
    mode, setMode, address, roster, cardById, progress: view_progress, manager, levelOf, view, navigate: setView,
    setFormation: (f) => update((p) => ({ ...p, team: { ...p.team, formation: f } })),
    togglePlayer,
    setCoach: (id) => {
      if (id && cardById.get(id)?.premium) return // collectible only, never fielded
      update((p) => { const team = cleanTeam(p.team); return { ...p, team: { ...team, coach: team.coach === id ? null : id } } })
    },
    claimDemoStarter: () => {
      if (claimedRef.current || progress.demoClaimed) return
      claimedRef.current = true
      update((p) => (p.demoClaimed ? p : { ...p, demoClaimed: true }))
    },
    resetDemo: () => {
      claimedRef.current = false
      update(() => loadProgress(null))
      setFinished(null)
    },
    finished, finishMatch,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
