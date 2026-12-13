import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAccount, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { useGame } from '@/state/GameContext'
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

  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, data: upgradeHash, reset: resetUpgrade } = useWriteContract()
  const upgradeReceipt = useWaitForTransactionReceipt({ hash: upgradeHash, chainId: ARC_CHAIN_ID })
  const { roster } = useGame()
  const [upgrading, setUpgrading] = useState(false)
  const [upgradeError, setUpgradeError] = useState<string>()
  const tokenId = target?.owned?.source === 'onchain' && target.owned.tokenId ? BigInt(target.owned.tokenId) : undefined
  const pointsQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'pointsOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: Boolean(address && CARDS_ADDRESS && tokenId !== undefined) } })
  const costQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'upgradeCost', args: tokenId !== undefined ? [tokenId] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: tokenId !== undefined && Boolean(CARDS_ADDRESS) } })
  useEffect(() => {
    if (!upgradeReceipt.isSuccess) return
    setUpgrading(false); resetUpgrade()
    void Promise.all([pointsQ.refetch(), costQ.refetch(), roster.refetch()])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upgradeReceipt.isSuccess])
  const player = target?.kind === 'player' ? getPlayerTemplate(target.templateId) : undefined
  const coach = target?.kind === 'coach' ? getCoachTemplate(target.templateId) : undefined
  const level = target?.info?.level ?? 1
  const max = target ? RARITY_MAX_LEVEL[target.rarity] : 1

  if (!target || (!player && !coach)) return null
  return (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-3 sm:items-center"
          onClick={onClose} role="dialog" aria-modal="true" aria-label="Card details"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="panel card-detail-panel screen-enter relative flex max-h-[92dvh] w-full max-w-3xl flex-col gap-6 overflow-y-auto p-5 sm:flex-row sm:p-7"
          >
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-lg text-parchment/70 hover:bg-white/10">
              <X size={20} />
            </button>
            <div className="mx-auto shrink-0">
              {player && <PlayerCard template={player} rarity={target.rarity} level={level} levelInfo={target.info} attrs={attributesAtLevel(player, level)} size="lg" locked={!target.owned} premium={target.owned?.premium} />}
              {coach && <CoachCard template={coach} rarity={target.rarity} level={level} levelInfo={target.info} size="lg" locked={!target.owned} premium={target.owned?.premium} />}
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
                    {target.owned.premium
                      ? `Onchain token #${target.owned.tokenId} · Premium collectible: tradable extra only — it cannot be fielded in your team or the Arena, and soulbound points do not upgrade it.`
                      : target.kind === 'player' && target.owned.source === 'onchain'
                      ? `Onchain token #${target.owned.tokenId} · level ${level}/${max} onchain. Win ghost battles to earn soulbound points, then upgrade here. Re-save your ghost team so battles use the new level.`
                      : <>{target.info && (target.info.maxed ? 'Max level reached.' : `XP ${target.info.xpInto} / ${target.info.xpNeeded} to level ${level + 1}.`)}
                    {target.owned.source === 'onchain' ? ` Onchain token #${target.owned.tokenId}. Coach XP is offchain.` : ' Demo card: not onchain.'}</>}
                  </>
                ) : (
                  'Not in your collection. Only the starter pack exists in this prototype, so this card cannot be obtained yet.'
                )}
              </div>
              {player && tokenId !== undefined && !target.owned?.premium && (
                <div className="panel-inner space-y-2 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gold-hi">⭐ {(pointsQ.data ?? 0n).toString()} soulbound points</span>
                    <span className="text-parchment/65">Level {level}/{max}</span>
                  </div>
                  {level >= max ? (
                    <p className="text-parchment/70">Max level reached for this rarity.</p>
                  ) : (
                    <button
                      type="button"
                      disabled={upgrading || costQ.data === undefined || (pointsQ.data ?? 0n) < (costQ.data ?? 0n)}
                      className="btn-gold flex min-h-[48px] w-full items-center justify-center rounded-lg px-4 text-sm disabled:opacity-50"
                      onClick={() => {
                        setUpgradeError(undefined); setUpgrading(true)
                        void (async () => {
                          try {
                            if (chainId !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
                            await writeContractAsync({ address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'upgradePlayer', args: [tokenId], chainId: ARC_CHAIN_ID })
                          } catch (e) {
                            setUpgrading(false)
                            const m = e instanceof Error ? e.message : String(e)
                            if (!/reject|denied|cancel/i.test(m)) setUpgradeError(m.slice(0, 180))
                          }
                        })()
                      }}
                    >
                      {upgrading ? 'UPGRADING…' : `UPGRADE TO LEVEL ${level + 1} · ⭐${(costQ.data ?? 0n).toString()} POINTS`}
                    </button>
                  )}
                  {(pointsQ.data ?? 0n) < (costQ.data ?? 0n) && level < max && (
                    <p className="text-xs text-parchment/60">Not enough points yet — win a ghost battle (+⭐10) or draw (+⭐3). Losing costs nothing.</p>
                  )}
                  {upgradeError && <p className="text-xs text-red-300">{upgradeError}</p>}
                </div>
              )}
            </div>
          </div>
        </div>
  )
}
