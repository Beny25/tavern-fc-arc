import { AnimatePresence, motion } from 'framer-motion'
import { AppShell } from '@/components/layout/AppShell'
import { RosterGate } from '@/components/RosterGate'
import { ArenaScreen } from '@/components/screens/ArenaScreen'
import { CollectionScreen } from '@/components/screens/CollectionScreen'
import { HomeScreen } from '@/components/screens/HomeScreen'
import { ResultsScreen } from '@/components/screens/ResultsScreen'
import { StarterPackScreen } from '@/components/screens/StarterPackScreen'
import { TeamBuilderScreen } from '@/components/screens/TeamBuilderScreen'
import { GameProvider, useGame, type View } from '@/state/GameContext'

const SCREENS: Record<View, () => JSX.Element> = {
  home: HomeScreen,
  collection: CollectionScreen,
  starter: StarterPackScreen,
  team: TeamBuilderScreen,
  arena: ArenaScreen,
  results: ResultsScreen,
}

const GATED: View[] = ['collection', 'team', 'arena']

function Screens() {
  const { view, mode } = useGame()
  const Screen = SCREENS[view]
  const body = GATED.includes(view) ? <RosterGate><Screen /></RosterGate> : <Screen />
  return (
    <AppShell>
      <AnimatePresence mode="wait">
        <motion.div key={`${mode}-${view}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {body}
        </motion.div>
      </AnimatePresence>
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
