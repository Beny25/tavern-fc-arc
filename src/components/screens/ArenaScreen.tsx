import { motion } from 'framer-motion'
import { FastForward, Package, RefreshCw, Swords, Users } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { CommentaryFeed, Scoreboard } from '@/components/arena/MatchHud'
import { GhostArena } from '@/components/GhostArena'
import { PitchView } from '@/components/arena/PitchView'
import { EmptyState, SectionTitle } from '@/components/ui/bits'
import { MATCHUP_EDGES } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { simulateMatch } from '@/game/engine/simulate'
import type { MatchResult } from '@/game/engine/types'
import { buildBotTeam } from '@/game/teams'
import type { TeamSetup } from '@/game/types'
import { usePlayback } from '@/hooks/usePlayback'
import { useGame } from '@/state/GameContext'
import { useMyTeam } from '@/state/useMyTeam'

const newSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] || 1) >>> 0

function TeamPreview({ team, side, templateOf }: { team: TeamSetup; side: 'home' | 'away'; templateOf: (id: string) => number | null }) {
  const { cardById, levelOf } = useGame()
  const coachTpl = (() => {
    const owned = cardById.get(team.coach.id)
    return getCoachTemplate(owned ? owned.templateId : Number(team.coach.id.split('-c')[1]))
  })()
  return (
    <div className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className={side === 'home' ? 'font-display font-extrabold text-gold-hi' : 'font-display font-extrabold text-[#e58a7f]'}>{team.name}</div>
        <div className="text-xs font-bold tracking-wider text-parchment/60">{team.formation} · {team.coach.style}</div>
      </div>
      <div className="flex flex-wrap items-end justify-center gap-2">
        {team.players.map((p) => {
          const tid = templateOf(p.id)
          const t = tid != null ? getPlayerTemplate(tid) : undefined
          const owned = cardById.get(p.id)
          return t ? <PlayerCard key={p.id} template={t} rarity={owned?.rarity ?? t.rarity} level={p.level} levelInfo={owned ? levelOf(owned) : undefined} attrs={p.attrs} size="xs" /> : null
        })}
        {coachTpl && <CoachCard template={coachTpl} rarity={cardById.get(team.coach.id)?.rarity ?? coachTpl.rarity} level={team.coach.level} size="xs" />}
      </div>
    </div>
  )
}

export function ArenaScreen() {
  const { roster, cardById, navigate, finishMatch } = useGame()
  const { team, complete, avgLevel } = useMyTeam()
  const [seed, setSeed] = useState(newSeed)
  const [match, setMatch] = useState<MatchResult | null>(null)
  const [fullTime, setFullTime] = useState(false)
  const finishedRef = useRef(false)

  const bot = useMemo(() => buildBotTeam(seed, avgLevel), [seed, avgLevel])
  const templateOf = (id: string): number | null => {
    if (id.startsWith('bot-p')) return Number(id.slice(5))
    return cardById.get(id)?.templateId ?? null
  }

  const onDone = () => {
    if (!match || finishedRef.current) return
    finishedRef.current = true
    finishMatch(match, [...match.home.players.map((p) => ({ instanceId: p.id })), { instanceId: match.home.coach.id }])
    setFullTime(true)
  }
  const { index, done, skip } = usePlayback(match ? match.events : null, onDone)
  const event = match && index >= 0 ? match.events[index] : undefined

  if (!roster.claimed) {
    return (
      <div>
        <GhostArena />
        <EmptyState icon={<Package size={34} />} title="The arena needs a squad" body="Claim your starter pack to get players and coaches, then build a team."
        action={<button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => navigate('starter')}>OPEN STARTER PACK</button>} />
      </div>
    )
  }
  if (!complete || !team) {
    return (
      <div>
        <GhostArena />
        <EmptyState icon={<Users size={34} />} title="Your team is not ready" body="Pick 5 players (1 GK, 1 DF, 2 MF, 1 FW), 1 coach and a formation in the Team Builder before kick-off."
        action={<button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => navigate('team')}>OPEN TEAM BUILDER</button>} />
      </div>
    )
  }

  const kickOff = () => {
    finishedRef.current = false
    setFullTime(false)
    setMatch(simulateMatch(team, bot, newSeed()))
  }

  const edgeMine = MATCHUP_EDGES.find((e) => e.style === team.coach.style && e.vs === bot.coach.style)
  const edgeTheirs = MATCHUP_EDGES.find((e) => e.style === bot.coach.style && e.vs === team.coach.style)

  if (!match) {
    return (
      <div>
        <GhostArena />
        <SectionTitle sub="Offchain practice: a bot opponent is waiting. Once the match starts it plays out on its own, in about 45 seconds. XP from practice is saved in this browser only.">Practice vs Bot</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-2">
          <TeamPreview team={team} side="home" templateOf={templateOf} />
          <TeamPreview team={bot} side="away" templateOf={templateOf} />
        </div>
        <div className="mt-4 space-y-1 text-center text-sm">
          {edgeMine && <p className="text-moss">Coach edge for you: {edgeMine.note}</p>}
          {edgeTheirs && <p className="text-ember">Coach edge for them: {edgeTheirs.note}</p>}
          {!edgeMine && !edgeTheirs && <p className="text-parchment/60">Neutral coach matchup. Attributes and stamina decide it.</p>}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" className="btn-ghost flex min-h-[48px] items-center gap-2 rounded-lg px-5 text-sm" onClick={() => setSeed(newSeed())}>
            <RefreshCw size={16} /> FIND ANOTHER OPPONENT
          </button>
          <button type="button" className="btn-gold flex min-h-[56px] items-center gap-2 rounded-xl px-10 text-lg" onClick={kickOff}>
            <Swords size={20} /> KICK OFF
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Scoreboard match={match} event={event} />
      <PitchView match={match} event={event} templateOf={templateOf} />
      <CommentaryFeed events={match.events} index={Math.max(index, 0)} />
      <div className="flex flex-wrap items-center justify-center gap-3">
        {!done && (
          <button type="button" onClick={skip} className="btn-ghost flex min-h-[44px] items-center gap-2 rounded-lg px-5 text-xs">
            <FastForward size={15} /> SKIP TO RESULT
          </button>
        )}
        {fullTime && (
          <motion.button
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} type="button"
            className="btn-gold min-h-[56px] rounded-xl px-10 text-lg" onClick={() => navigate('results')}
          >
            VIEW MATCH RESULTS
          </motion.button>
        )}
      </div>
    </div>
  )
}
