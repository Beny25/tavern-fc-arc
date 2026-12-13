import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { ATTR_KEYS, ATTR_LABEL, RARITY_MAX_LEVEL } from '@/game/balance'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { attributesAtLevel, type LevelInfo } from '@/game/progression'
import type { OwnedCard, Rarity } from '@/game/types'
import { CoachCard } from './CoachCard'
import { PlayerCard, RarityPips } from './PlayerCard'

export interface DetailTarget {
  kind: 'player' | 'coach'
  templateId: number
  rarity: Rarity
  owned?: OwnedCard
  info?: LevelInfo
}

export function CardDetail({ target, onClose }: { target: DetailTarget | null; onClose: () => void }) {
  useEffect(() => {
    if (!target) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [target, onClose])

  const player = target?.kind === 'player' ? getPlayerTemplate(target.templateId) : undefined
  const coach = target?.kind === 'coach' ? getCoachTemplate(target.templateId) : undefined
  const level = target?.info?.level ?? 1
  const max = target ? RARITY_MAX_LEVEL[target.rarity] : 1

  return (
    <AnimatePresence>
      {target && (player || coach) && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose} role="dialog" aria-modal="true" aria-label="Card details"
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="panel relative flex max-h-[92dvh] w-full max-w-3xl flex-col gap-6 overflow-y-auto p-5 sm:flex-row sm:p-7"
          >
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-lg text-parchment/70 hover:bg-white/10">
              <X size={20} />
            </button>
            <div className="mx-auto shrink-0">
              {player && <PlayerCard template={player} rarity={target.rarity} level={level} levelInfo={target.info} attrs={attributesAtLevel(player, level)} size="lg" locked={!target.owned} />}
              {coach && <CoachCard template={coach} rarity={target.rarity} level={level} levelInfo={target.info} size="lg" locked={!target.owned} />}
            </div>
            <div className="min-w-0 flex-1 space-y-4 pr-8">
              <div>
                <h2 className="font-display text-2xl font-black text-cream">{(player ?? coach)!.name}</h2>
                <p className="italic text-parchment/70">{(player ?? coach)!.title}</p>
                <div className="mt-2 flex items-center gap-3 text-sm">
                  <RarityPips rarity={target.rarity} />
                  <span className="font-bold text-gold-hi">{target.rarity}</span>
                  <span className="text-parchment/60">Max level {max}</span>
                </div>
              </div>
              <p className="text-pretty text-parchment/85">{(player ?? coach)!.flavor}</p>
              {player && (
                <>
                  <div className="panel-inner p-3">
                    <div className="font-display text-xs font-extrabold tracking-widest text-gold">SPECIAL SKILL: {player.skill.name.toUpperCase()}</div>
                    <p className="mt-1 text-sm text-parchment/85">{player.skill.description}</p>
                  </div>
                  <div className="panel-inner p-3 text-sm">
                    <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">ATTRIBUTES AT LEVEL {level} / {max}</div>
                    <div className="grid grid-cols-5 gap-2 text-center">
                      {ATTR_KEYS.map((k) => (
                        <div key={k}>
                          <div className="text-lg font-black text-cream">{attributesAtLevel(player, level)[k]}</div>
                          <div className="text-[10px] font-bold tracking-wider text-parchment/60">{ATTR_LABEL[k]}</div>
                          <div className="text-[10px] text-parchment/50">max {attributesAtLevel(player, max)[k]}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {coach && (
                <div className="panel-inner space-y-2 p-3 text-sm">
                  <div className="font-display text-xs font-extrabold tracking-widest text-gold">{coach.style.toUpperCase()}: {coach.passiveName.toUpperCase()}</div>
                  <p className="text-parchment/85">{coach.passive}</p>
                  <p><span className="font-bold text-moss">Strong against:</span> {coach.strengths}</p>
                  <p><span className="font-bold text-ember">Weak against:</span> {coach.weakness}</p>
                  <p className="text-xs text-parchment/60">Each level makes the tactical effect about 3% stronger.</p>
                </div>
              )}
              <div className="text-sm text-parchment/70">
                {target.owned ? (
                  <>
                    {target.info && (target.info.maxed ? 'Max level reached.' : `XP ${target.info.xpInto} / ${target.info.xpNeeded} to level ${level + 1}.`)}
                    {target.owned.source === 'onchain' ? ` Onchain token #${target.owned.tokenId}. XP and level are offchain.` : ' Demo card: not onchain.'}
                  </>
                ) : (
                  'Not in your collection. Only the starter pack exists in this prototype, so this card cannot be obtained yet.'
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
