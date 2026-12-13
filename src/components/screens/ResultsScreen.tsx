import { Swords } from 'lucide-react'
import { MatchResults } from '@/components/results/MatchResults'
import { EmptyState } from '@/components/ui/bits'
import { useGame } from '@/state/GameContext'

export function ResultsScreen() {
  const { finished, navigate } = useGame()
  if (!finished) {
    return (
      <EmptyState
        icon={<Swords size={34} />} title="No match to show" body="Play a match in the Battle Arena and the results land here."
        action={<button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => navigate('arena')}>GO TO ARENA</button>}
      />
    )
  }
  return <MatchResults done={finished} onTeam={() => navigate('team')} onAgain={() => navigate('arena')} />
}
