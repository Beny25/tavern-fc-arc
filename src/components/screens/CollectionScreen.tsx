import { PackageOpen } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CardDetail, type DetailTarget } from '@/components/cards/CardDetail'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { Chip, SectionTitle } from '@/components/ui/bits'
import { RARITIES } from '@/game/balance'
import { COACH_TEMPLATES } from '@/game/data/coaches'
import { PLAYER_TEMPLATES } from '@/game/data/players'
import { attributesAtLevel } from '@/game/progression'
import type { OwnedCard, Rarity } from '@/game/types'
import { useGame } from '@/state/GameContext'

type Tab = 'players' | 'coaches'

export function CollectionScreen() {
  const { roster, cardById, levelOf, navigate } = useGame()
  const [tab, setTab] = useState<Tab>('players')
  const [rarity, setRarity] = useState<Rarity | 'All'>('All')
  const [detail, setDetail] = useState<DetailTarget | null>(null)
  const [visible, setVisible] = useState(12)
  useEffect(() => { setVisible(12) }, [tab, rarity])

  const owned = useMemo(() => [...cardById.values()], [cardById])
  const playersOwned = new Set(owned.filter((c) => c.kind === 'player').map((c) => c.templateId)).size
  const coachesOwned = new Set(owned.filter((c) => c.kind === 'coach').map((c) => c.templateId)).size

  const entries = useMemo(() => {
    const templates = tab === 'players' ? PLAYER_TEMPLATES : COACH_TEMPLATES
    return templates.flatMap((t) => {
      const kind = tab === 'players' ? 'player' : 'coach'
      const mine = owned.filter((c) => c.kind === kind && c.templateId === t.id)
      const list = mine.length ? mine.map((c) => ({ t, card: c as OwnedCard | undefined })) : [{ t, card: undefined as OwnedCard | undefined }]
      return list.filter((e) => rarity === 'All' || (e.card?.rarity ?? t.rarity) === rarity)
    })
  }, [tab, rarity, owned])

  return (
    <div>
      <SectionTitle sub="14 player cards and 6 coach cards. Player levels are onchain (upgrade with soulbound points in card detail); coach XP is local.">
        Card Collection
      </SectionTitle>

      {!roster.claimed && (
        <div className="panel mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3 text-parchment/85"><PackageOpen className="text-gold-hi" /> You have no cards yet. The starter pack gives you 6 players and 2 coaches.</div>
          <button type="button" className="btn-gold min-h-[44px] rounded-lg px-5 text-sm" onClick={() => navigate('starter')}>Open starter pack</button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Chip active={tab === 'players'} onClick={() => setTab('players')}>Players {playersOwned}/14</Chip>
        <Chip active={tab === 'coaches'} onClick={() => setTab('coaches')}>Coaches {coachesOwned}/6</Chip>
        <span className="mx-1 hidden h-6 w-px bg-gold/25 sm:block" />
        {(['All', ...RARITIES] as const).map((r) => (
          <Chip key={r} active={rarity === r} onClick={() => setRarity(r)}>{r}</Chip>
        ))}
      </div>

      {entries.length === 0 ? (
        <p className="py-12 text-center text-parchment/60">No cards match this filter.</p>
      ) : (
        <>
        <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {entries.slice(0, visible).map(({ t, card }) => {
            const info = card ? levelOf(card) : undefined
            const r = card?.rarity ?? t.rarity
            const open = () => setDetail({ kind: tab === 'players' ? 'player' : 'coach', templateId: t.id, rarity: r, owned: card, info })
            return (
              <div key={card?.instanceId ?? `${tab}-${t.id}`} className="collection-card w-full max-w-[188px]">
                {tab === 'players' ? (
                  <PlayerCard
                    template={PLAYER_TEMPLATES[t.id]} premium={card?.premium} rarity={r} level={info?.level ?? 1} levelInfo={info}
                    attrs={attributesAtLevel(PLAYER_TEMPLATES[t.id], info?.level ?? 1)} size="md" locked={!card} onClick={open} className="w-full"
                  />
                ) : (
                  <CoachCard template={COACH_TEMPLATES[t.id]} premium={card?.premium} rarity={r} level={info?.level ?? 1} levelInfo={info} size="md" locked={!card} onClick={open} className="w-full" />
                )}
              </div>
            )
          })}
        </div>
        {visible < entries.length && (
          <div className="mt-8 text-center">
            <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-6 text-sm" onClick={() => setVisible((v) => v + 12)}>
              Show more cards ({entries.length - visible} left)
            </button>
          </div>
        )}
        </>
      )}
      <p className="mt-8 text-center text-xs text-parchment/50">
        Locked cards are catalog previews. Free cards are soulbound and field your team/Arena; Premium NFT cards are optional collectible/tradable extras and cannot be fielded.
      </p>
      <CardDetail target={detail} onClose={() => setDetail(null)} />
    </div>
  )
}
