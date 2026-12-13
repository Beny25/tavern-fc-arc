import { Ghost, Play, RotateCcw, Save, ShieldAlert, Swords, Trophy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { encodeAbiParameters, keccak256, type Address, type Hex } from 'viem'
import {
  useAccount, useBlockNumber, usePublicClient, useReadContract, useReadContracts,
  useSwitchChain, useWaitForTransactionReceipt, useWriteContract,
} from 'wagmi'
import { ErrorNote, Spinner } from '@/components/ui/bits'
import { TeamLogo } from '@/components/TeamLogo'
import { COACH_TEMPLATES } from '@/game/data/coaches'
import { PLAYER_TEMPLATES } from '@/game/data/players'
import { computeBattleRounds, deriveBattleSeed, type BattleOutcome } from '@/game/battle'
import { friendlyError } from '@/hooks/useStarterClaim'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi, txUrl } from '@/lib/contract'
import { isValidDailySecret, pickDailySecret } from '@/lib/daily'
import { useGame } from '@/state/GameContext'
import { useMyTeam } from '@/state/useMyTeam'

const SLOT_LABELS = ['GK', 'DEF', 'MID', 'MID', 'FWD']
const SLOT_POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Midfielder', 'Forward']
const FORMATION_LABELS = ['Balanced Five', 'Front Foot']

function secretHex(): Hex {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return `0x${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`
}
const battleKey = (a: string, nonce: bigint) =>
  `tavernfc.battle-secret.${(CARDS_ADDRESS ?? '').toLowerCase()}.${a.toLowerCase()}.${nonce}`
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

function battleError(e: unknown): string {
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase()
  if (msg.includes('resultmismatch')) return 'The contract recomputed a different score and rejected the claim. Refresh and reveal again.'
  if (msg.includes('battlepending')) return 'You already have a pending battle. Reveal or expire it first.'
  if (msg.includes('noghostteam')) return 'Both sides need a saved ghost team first.'
  if (msg.includes('wrongposition')) return 'Your five is not a legal GK / DEF / MID / MID / FWD lineup. Fix it in the Team Builder.'
  if (msg.includes('cannotbattleself')) return 'You cannot battle your own ghost team.'
  return friendlyError(e)
}

interface RecordedResult { battleId: bigint; hash: string; outcome: BattleOutcome; defender: string }

/**
 * Async PvC ghost-team battles (v4). Save a frozen snapshot of your legal
 * five + coach onchain, challenge another wallet's saved ghost while they are
 * offline, then reveal: the contract derives the seed from your secret plus a
 * future block hash and recomputes the score itself — a fake claimed score
 * reverts. Playback here is a deterministic replay of that same formula.
 */
export function GhostArena() {
  const { mode, cardById, navigate } = useGame()
  const { address, chainId } = useAccount()
  const { team, complete, formation } = useMyTeam()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, data: hash, reset } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: ARC_CHAIN_ID })
  const publicClient = usePublicClient({ chainId: ARC_CHAIN_ID })
  const blockQ = useBlockNumber({ chainId: ARC_CHAIN_ID, watch: true })
  const [busy, setBusy] = useState(false)
  const [action, setAction] = useState<string>()
  const [error, setError] = useState<string>()
  const [future, setFuture] = useState<{ commitBlock: bigint; hash: Hex }>()
  const [shownRounds, setShownRounds] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [recorded, setRecorded] = useState<RecordedResult>()
  const handled = useRef<string>()

  const enabled = mode === 'wallet' && !!address && !!CARDS_ADDRESS
  const countQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostCount', chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const ghostOffset = countQ.data !== undefined && countQ.data > 50n ? countQ.data - 50n : 0n
  const teamsQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostTeams', args: [ghostOffset, 50n], chainId: ARC_CHAIN_ID, query: { enabled: enabled && countQ.data !== undefined, refetchInterval: 20_000 } })
  const mineQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostTeamOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const pendingQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'pendingBattleOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 10_000 } })
  const nonceQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleNonce', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled } })
  const recordQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleRecordOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const pendingId = pendingQ.data?.[0] ? pendingQ.data[1] : undefined
  const battleQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleOf', args: pendingId !== undefined ? [pendingId] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: enabled && pendingId !== undefined, refetchInterval: 10_000 } })
  const battle = battleQ.data

  const opponents = useMemo(
    () => (teamsQ.data ?? []).filter((g) => g.exists && address && g.owner.toLowerCase() !== address.toLowerCase()),
    [teamsQ.data, address],
  )
  const oppMetaQ = useReadContracts({
    contracts: opponents.flatMap((g) => [
      { address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'teamOf', args: [g.owner], chainId: ARC_CHAIN_ID } as const,
      { address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleRecordOf', args: [g.owner], chainId: ARC_CHAIN_ID } as const,
    ]),
    query: { enabled: enabled && opponents.length > 0 },
  })
  const defenderTeamQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'teamOf', args: battle ? [battle.defender] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: enabled && !!battle } })

  // My current lineup in slot order, for saving a ghost snapshot.
  const lineup = useMemo(() => {
    if (!team || !complete) return null
    const cards = team.players.map((p) => cardById.get(p.id))
    const coach = cardById.get(team.coach.id)
    if (cards.some((c) => !c?.tokenId) || !coach?.tokenId) return null
    const legal = cards.every((c, i) => PLAYER_TEMPLATES[c!.templateId]?.position === SLOT_POSITIONS[i])
    return {
      tokenIds: cards.map((c) => BigInt(c!.tokenId!)) as [bigint, bigint, bigint, bigint, bigint],
      coachTokenId: BigInt(coach.tokenId),
      templates: cards.map((c) => c!.templateId),
      coachTemplate: coach.templateId,
      formationCode: formation === '1-1-2-1-attack' ? 1 : 0,
      legal,
    }
  }, [team, complete, cardById, formation])

  const myGhost = mineQ.data?.exists ? mineQ.data : undefined
  const ghostStale = Boolean(myGhost && lineup && (
    myGhost.formation !== lineup.formationCode
    || myGhost.coachTokenId !== lineup.coachTokenId
    || myGhost.playerTokenIds.some((id, i) => id !== lineup.tokenIds[i])
  ))

  const currentBlock = blockQ.data
  const revealReady = Boolean(battle && currentBlock !== undefined && currentBlock > battle.commitBlock + 1n)
  const revealExpired = Boolean(battle && currentBlock !== undefined && currentBlock > battle.commitBlock + 250n)
  const storedSecret = address && battle ? localStorage.getItem(battleKey(address, battle.nonce)) : null
  const secret: Hex | undefined = isValidDailySecret(storedSecret) ? storedSecret : undefined

  // Fetch the future block hash once it exists; the seed (and score) is then
  // fixed and replayable locally before the reveal transaction records it.
  const futureHash = battle && future?.commitBlock === battle.commitBlock ? future.hash : undefined
  const [seenBattle, setSeenBattle] = useState<bigint>()
  if (seenBattle !== pendingId) {
    setSeenBattle(pendingId)
    setShownRounds(0)
    setPlaying(false)
  }
  useEffect(() => {
    if (!battle || !revealReady || !publicClient) return
    let cancelled = false
    const commitBlock = battle.commitBlock
    publicClient.getBlock({ blockNumber: commitBlock + 1n })
      .then((b) => { if (!cancelled && b.hash) setFuture({ commitBlock, hash: b.hash }) })
      .catch(() => { /* refetch on next block via revealReady deps */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle?.commitBlock, revealReady, publicClient])

  const outcome = useMemo<BattleOutcome | undefined>(() => {
    if (!battle || !secret || !futureHash || pendingId === undefined) return undefined
    const seed = deriveBattleSeed({
      secret, futureBlockHash: futureHash, battleId: pendingId,
      challengerHash: battle.challengerHash, defenderHash: battle.defenderHash,
    })
    return computeBattleRounds(seed,
      { players: [...battle.challengerTemplates], coachTemplate: battle.challengerCoach, formation: battle.challengerFormation },
      { players: [...battle.defenderTemplates], coachTemplate: battle.defenderCoach, formation: battle.defenderFormation })
  }, [battle, secret, futureHash, pendingId])

  useEffect(() => {
    if (!playing || !outcome) return
    if (shownRounds >= outcome.rounds.length) { setPlaying(false); return }
    const t = setTimeout(() => setShownRounds((n) => n + 1), 650)
    return () => clearTimeout(t)
  }, [playing, shownRounds, outcome])

  async function send(label: string, fn: () => Promise<unknown>) {
    setError(undefined); setBusy(true); setAction(label)
    try {
      if (chainId !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
      await fn()
    } catch (e) {
      setBusy(false)
      const t = battleError(e)
      if (!t.startsWith('Transaction cancelled')) setError(t)
    }
  }

  useEffect(() => {
    if (!receipt.isSuccess || !hash || handled.current === hash) return
    handled.current = hash
    void (async () => {
      if (receipt.data?.status === 'reverted') {
        setError('The transaction reverted onchain. Check the battle status below and try again.')
      } else if (action === 'reveal' && outcome && pendingId !== undefined && battle) {
        setRecorded({ battleId: pendingId, hash, outcome, defender: battle.defender })
        if (address) localStorage.removeItem(battleKey(address, battle.nonce))
      }
      await Promise.all([countQ.refetch(), teamsQ.refetch(), mineQ.refetch(), pendingQ.refetch(), nonceQ.refetch(), recordQ.refetch(), battleQ.refetch()])
      setBusy(false); reset()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess, hash, action])

  const saveGhost = () => lineup && send('save', () => writeContractAsync({
    address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'saveGhostTeam',
    args: [lineup.tokenIds, lineup.coachTokenId, lineup.formationCode], chainId: ARC_CHAIN_ID,
  }))

  const challenge = (defender: Address) => {
    if (!address || nonceQ.data === undefined) return
    setRecorded(undefined)
    // Reuse the secret for this nonce if an earlier start tx may land late.
    const sec = pickDailySecret(localStorage.getItem(battleKey(address, nonceQ.data)), secretHex)
    localStorage.setItem(battleKey(address, nonceQ.data), sec)
    const commitment = keccak256(encodeAbiParameters(
      [{ type: 'address' }, { type: 'bytes32' }, { type: 'address' }, { type: 'uint256' }],
      [address, sec, defender, nonceQ.data],
    ))
    void send('start', () => writeContractAsync({
      address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'startBattle',
      args: [defender, commitment], chainId: ARC_CHAIN_ID,
    }))
  }

  const reveal = () => {
    if (!secret || !outcome || pendingId === undefined) return
    void send('reveal', () => writeContractAsync({
      address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'revealBattle',
      args: [pendingId, secret, outcome.homeGoals, outcome.awayGoals], chainId: ARC_CHAIN_ID,
    }))
  }

  const expire = () => pendingId !== undefined && send('expire', () => writeContractAsync({
    address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'expireBattle',
    args: [pendingId], chainId: ARC_CHAIN_ID,
  }))

  const record = recordQ.data
  const defenderName = defenderTeamQ.data?.[2] ? defenderTeamQ.data[0] : battle ? short(battle.defender) : ''

  return (
    <section className="panel mb-6 p-5 sm:p-6" aria-labelledby="ghost-arena">
      <div className="mb-1 flex items-center gap-2">
        <Ghost size={22} className="text-gold-hi" aria-hidden />
        <h2 id="ghost-arena" className="font-display text-xl font-extrabold text-cream">Ghost Arena — async battles</h2>
      </div>
      <p className="max-w-3xl text-sm text-parchment/75">
        Save a frozen snapshot of your team onchain, then challenge another wallet&apos;s saved
        ghost team while they are offline. The contract locks both snapshots, mixes your secret
        with a future block hash, and <strong className="text-cream">recomputes the score itself</strong> —
        a fake result reverts. No stakes, no rewards, testnet only.
      </p>

      {mode === 'demo' || !address ? (
        <p className="mt-4 rounded-lg border border-gold/25 bg-black/30 px-4 py-3 text-sm text-parchment/80">
          Ghost battles need a connected wallet on Arc Testnet. Demo cards and the bot match below
          stay offchain practice.
        </p>
      ) : (
        <>
          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="panel-inner p-4">
              <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">YOUR GHOST TEAM</div>
              {mineQ.isLoading ? <Spinner /> : myGhost ? (
                <div className="space-y-1 text-sm text-parchment/85">
                  <p>
                    Saved onchain (v{myGhost.version.toString()}) · {FORMATION_LABELS[myGhost.formation]} · coach{' '}
                    {COACH_TEMPLATES[myGhost.coachTemplate]?.name}
                  </p>
                  <p className="text-parchment/65">
                    {myGhost.playerTemplates.map((t, i) => `${SLOT_LABELS[i]} ${PLAYER_TEMPLATES[t]?.name}`).join(' · ')}
                  </p>
                  <p className="font-mono text-[11px] text-parchment/50">snapshot {myGhost.snapshotHash.slice(0, 18)}…</p>
                  {ghostStale && <p className="text-ember">Your current lineup differs from the saved ghost. Save again to update it; locked battles keep the old snapshot.</p>}
                </div>
              ) : (
                <p className="text-sm text-parchment/75">No ghost team saved yet. Save your current legal five + coach so others can challenge you, and so you can challenge them.</p>
              )}
              {record && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-parchment/75">
                  <Trophy size={14} className="text-gold-hi" aria-hidden />
                  Ghost record: {record[0].toString()}W · {record[1].toString()}L · {record[2].toString()}D
                </p>
              )}
              {!complete || !lineup ? (
                <button type="button" className="btn-ghost mt-3 min-h-[48px] rounded-lg px-5 text-sm" onClick={() => navigate('team')}>
                  BUILD A TEAM FIRST
                </button>
              ) : !lineup.legal ? (
                <p className="mt-3 text-sm text-ember">
                  Your five is not position-legal (needs 1 GK, 1 DEF, 2 MID, 1 FWD in their natural slots).
                  The contract rejects out-of-position ghosts — fix it in the Team Builder.
                </p>
              ) : (
                <button type="button" disabled={busy} className="btn-gold mt-3 flex min-h-[48px] items-center gap-2 rounded-lg px-5 text-sm" onClick={() => void saveGhost()}>
                  <Save size={16} aria-hidden /> {busy && action === 'save' ? 'SAVING…' : myGhost ? 'UPDATE GHOST TEAM ONCHAIN' : 'SAVE GHOST TEAM ONCHAIN'}
                </button>
              )}
            </div>

            <div className="panel-inner p-4">
              <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">PENDING BATTLE</div>
              {pendingQ.isLoading ? <Spinner /> : !battle ? (
                <p className="text-sm text-parchment/75">No pending battle. Challenge a ghost team below — one pending battle at a time.</p>
              ) : (
                <div className="space-y-2 text-sm text-parchment/85">
                  <p>Battle #{pendingId?.toString()} vs <strong className="text-cream">{defenderName}</strong> · committed at block {battle.commitBlock.toString()}</p>
                  <p className="text-parchment/65">
                    Your locked five: {battle.challengerTemplates.map((t) => PLAYER_TEMPLATES[t]?.name).join(', ')}<br />
                    Their locked five: {battle.defenderTemplates.map((t) => PLAYER_TEMPLATES[t]?.name).join(', ')}
                  </p>
                  {!secret ? (
                    <p className="text-ember">The battle secret is not on this device, so this battle cannot be revealed here. After the reveal window it can be expired as a forfeit.</p>
                  ) : !revealReady ? (
                    <p className="flex items-center gap-2"><Spinner /> Waiting for the next blocks — the seed needs a block hash nobody knew when you committed.</p>
                  ) : revealExpired ? (
                    <p className="text-ember">Reveal window expired. Expire the battle to record the forfeit and free your slot.</p>
                  ) : !outcome ? (
                    <p className="flex items-center gap-2"><Spinner /> Deriving the battle seed from the future block hash…</p>
                  ) : (
                    <>
                      <div className="rounded-lg bg-black/40 px-4 py-3 text-center">
                        <div className="font-display text-3xl font-black text-cream">
                          {shownRounds === 0 ? '– : –' : `${outcome.rounds[shownRounds - 1].homeScore} : ${outcome.rounds[shownRounds - 1].awayScore}`}
                        </div>
                        <div className="text-xs tracking-wider text-parchment/60">
                          {shownRounds === 0 ? '10 rounds, replayable from the seed' : `after round ${shownRounds} of 10`}
                        </div>
                      </div>
                      {shownRounds > 0 && (
                        <ul className="space-y-1 text-[13px] text-parchment/75">
                          {outcome.rounds.slice(0, shownRounds).map((r) => (
                            <li key={r.round}>
                              Round {r.round + 1}: {r.homeGoal ? '⚽ you score' : 'your chance missed'} · {r.awayGoal ? '⚽ they score' : 'their chance missed'}
                              {' '}({r.homeScore}:{r.awayScore})
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn-ghost flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm"
                          onClick={() => { setShownRounds(0); setPlaying(true) }}>
                          {shownRounds === 0 ? <Play size={15} aria-hidden /> : <RotateCcw size={15} aria-hidden />}
                          {shownRounds === 0 ? 'PLAY BATTLE' : 'REPLAY'}
                        </button>
                        <button type="button" disabled={busy} className="btn-gold min-h-[44px] rounded-lg px-4 text-sm" onClick={reveal}>
                          {busy && action === 'reveal' ? 'RECORDING…' : `RECORD RESULT ONCHAIN (${outcome.homeGoals}:${outcome.awayGoals})`}
                        </button>
                      </div>
                      <p className="text-xs text-parchment/55">
                        The contract recomputes this exact score from the seed + locked snapshots;
                        if the claimed score differed, the transaction would revert.
                      </p>
                    </>
                  )}
                  {revealExpired && (
                    <button type="button" disabled={busy} className="btn-ghost min-h-[44px] rounded-lg px-4 text-sm" onClick={() => void expire()}>
                      {busy && action === 'expire' ? 'EXPIRING…' : 'EXPIRE BATTLE (FORFEIT)'}
                    </button>
                  )}
                </div>
              )}
              {recorded && (
                <div className="mt-3 rounded-lg border border-moss/50 bg-moss/10 px-4 py-3 text-sm text-parchment/90" role="status">
                  <p>
                    Battle #{recorded.battleId.toString()} recorded onchain:{' '}
                    <strong className="text-cream">{recorded.outcome.homeGoals}:{recorded.outcome.awayGoals}</strong>{' '}
                    {recorded.outcome.winner === 1 ? '— you win 🏆' : recorded.outcome.winner === 2 ? '— ghost wins' : '— draw'}
                  </p>
                  <a className="text-gold-hi underline-offset-2 hover:underline" href={txUrl(recorded.hash)} target="_blank" rel="noopener noreferrer">
                    View result transaction ↗
                  </a>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5">
            <div className="mb-2 font-display text-xs font-extrabold tracking-widest text-gold">
              GHOST OPPONENTS {countQ.data !== undefined && `(${countQ.data.toString()} saved onchain)`}
            </div>
            {teamsQ.isLoading ? <Spinner /> : opponents.length === 0 ? (
              <p className="rounded-lg border border-gold/25 bg-black/30 px-4 py-3 text-sm text-parchment/80">
                No opponent ghost teams yet. Save yours above — the first challengers will find you here.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {opponents.map((g, i) => {
                  const teamMeta = oppMetaQ.data?.[i * 2]?.result as readonly [string, number, boolean] | undefined
                  const rec = oppMetaQ.data?.[i * 2 + 1]?.result as readonly [bigint, bigint, bigint] | undefined
                  const name = teamMeta?.[2] ? teamMeta[0] : short(g.owner)
                  return (
                    <div key={g.owner} className="panel-inner flex gap-3 p-4">
                      {teamMeta?.[2] && <TeamLogo logoId={teamMeta[1]} size={46} />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-display font-extrabold text-cream">{name}</span>
                          <span className="font-mono text-[11px] text-parchment/50">{short(g.owner)}</span>
                          {rec && <span className="text-xs text-parchment/65">{rec[0].toString()}W · {rec[1].toString()}L · {rec[2].toString()}D</span>}
                        </div>
                        <p className="mt-0.5 text-[13px] text-parchment/70">
                          {FORMATION_LABELS[g.formation]} · {COACH_TEMPLATES[g.coachTemplate]?.name} ({COACH_TEMPLATES[g.coachTemplate]?.style})
                        </p>
                        <p className="text-[13px] text-parchment/60">
                          {g.playerTemplates.map((t, s) => `${SLOT_LABELS[s]} ${PLAYER_TEMPLATES[t]?.name} (${PLAYER_TEMPLATES[t]?.rarity})`).join(' · ')}
                        </p>
                        <button type="button" disabled={busy || !myGhost || pendingId !== undefined}
                          className="btn-gold mt-2 flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-40"
                          onClick={() => challenge(g.owner)}>
                          <Swords size={15} aria-hidden /> {busy && action === 'start' ? 'STARTING…' : 'CHALLENGE GHOST'}
                        </button>
                        {!myGhost && <p className="mt-1 text-xs text-parchment/55">Save your ghost team first.</p>}
                        {pendingId !== undefined && <p className="mt-1 text-xs text-parchment/55">Finish your pending battle first.</p>}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {countQ.data !== undefined && countQ.data > 50n && (
              <p className="mt-2 text-xs text-parchment/55">Showing the 50 most recent ghost teams.</p>
            )}
          </div>
        </>
      )}

      <div className="mt-5 flex gap-2 rounded-lg border border-gold/20 bg-black/25 px-4 py-3 text-[13px] leading-relaxed text-parchment/70">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-gold-hi" aria-hidden />
        <p>
          Honest limits: the defender is offline — this is async PvC against a frozen snapshot, not live PvP.
          Scoring uses base card stats only; offchain XP/levels do not count. A snapshot stays as saved until
          its owner re-saves, even if a premium card is later sold. Abandoning a battle is a forfeit loss after
          the reveal window, not a free re-roll. One starter/daily claim per wallet limits farming but is not
          Sybil-proof identity.
        </p>
      </div>
    </section>
  )
}
