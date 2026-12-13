import { Suspense, lazy, type ComponentType } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { RosterGate } from '@/components/RosterGate'
const ArenaScreen = lazy(() => import('@/components/screens/ArenaScreen').then(m => ({ default: m.ArenaScreen })))
const CollectionScreen = lazy(() => import('@/components/screens/CollectionScreen').then(m => ({ default: m.CollectionScreen })))
import { HomeScreen } from '@/components/screens/HomeScreen'
const ResultsScreen = lazy(() => import('@/components/screens/ResultsScreen').then(m => ({ default: m.ResultsScreen })))
const StarterPackScreen = lazy(() => import('@/components/screens/StarterPackScreen').then(m => ({ default: m.StarterPackScreen })))
const TeamBuilderScreen = lazy(() => import('@/components/screens/TeamBuilderScreen').then(m => ({ default: m.TeamBuilderScreen })))
const MarketplaceScreen = lazy(() => import('@/components/screens/MarketplaceScreen').then(m => ({ default: m.MarketplaceScreen })))
import { GameProvider, useGame, type View } from '@/state/GameContext'

const SCREENS: Record<View, ComponentType> = {
  home: HomeScreen,
  collection: CollectionScreen,
  starter: StarterPackScreen,
  team: TeamBuilderScreen,
  arena: ArenaScreen,
  results: ResultsScreen,
  marketplace: MarketplaceScreen,
}

const GATED: View[] = ['collection', 'team'] // Arena shows its own one-flow connect/save-ghost states

function Screens() {
  const { view, mode } = useGame()
  const Screen = SCREENS[view]
  const body = <Suspense fallback={<div className="panel p-6 text-center text-parchment/70">Loading…</div>}>{GATED.includes(view) ? <RosterGate><Screen /></RosterGate> : <Screen />}</Suspense>
  return (
    <AppShell>
      <div key={`${mode}-${view}`} className="screen-enter">{body}</div>
    </AppShell>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Screens />
    </GameProvider>
  )
}
