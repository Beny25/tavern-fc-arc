import { FastForward, Ghost, Play, RotateCcw, Save, ShieldAlert, Swords, Trophy, Volume2, VolumeX, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { encodeAbiParameters, keccak256, parseEventLogs, type Address, type Hex } from 'viem'
import {
  useAccount, useBlockNumber, usePublicClient, useReadContract, useReadContracts,
  useSwitchChain, useWaitForTransactionReceipt, useWriteContract,
} from 'wagmi'
import { ErrorNote, Spinner } from '@/components/ui/bits'
import { TeamLogo } from '@/components/TeamLogo'
import { GhostPitch } from '@/components/arena/GhostPitch'
import { COACH_TEMPLATES } from '@/game/data/coaches'
import { PLAYER_TEMPLATES } from '@/game/data/players'
import { computeBattleRounds, deriveBattleSeed, type BattleOutcome } from '@/game/battle'
import { battleCommentary } from '@/game/commentary'
import { speakCommentary, stopCommentary } from '@/lib/commentaryAudio'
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
  if (msg.includes('premiumcardnotallowed')) return 'Premium cards are collectible/tradable extras only and cannot enter the Arena. Field free soulbound cards in the Team Builder.'
  if (msg.includes('wrongposition')) return 'Your five is not a legal GK / DEF / MID / MID / FWD lineup. Fix it in the Team Builder.'
  if (msg.includes('cannotbattleself')) return 'You cannot battle your own ghost team.'
  if (msg.includes('revealwindowexpired')) return 'This battle expired before the result was confirmed (250 blocks ≈ 2 minutes on Arc). Expire it to free your slot, or commit a new battle — the old one forfeits automatically.'
  if (msg.includes('battlenotexpired')) return 'This battle has not expired yet. Kick off and confirm the result first.'
  if (msg.includes('badsecret')) return 'The battle secret on this device does not match. Reveal on the device that committed, or expire after the window.'
  if (msg.includes('battlenotpending')) return 'This battle is already recorded. Refresh — you can challenge a ghost again.'
  if (msg.includes('notchallenger')) return 'Only the challenger can reveal this battle.'
  return friendlyError(e)
}

interface RecordedResult { battleId: bigint; hash: string; outcome: BattleOutcome; defender: string; pointsAwarded: bigint }

/** Actual points text: the contract may award 0 on a same-pair rematch
 *  (pair already earned today) or at the 30/day cap, so never promise +10. */
function pointsText(winner: number, awarded?: bigint): string {
  if (winner === 2) return 'ghost wins, you earn 0 and pay nothing'
  if (awarded === undefined) return winner === 1 ? 'you win 🏆 — up to +⭐10 soulbound points' : 'draw — up to +⭐3 soulbound points'
  if (awarded > 0n) return `${winner === 1 ? 'you win 🏆' : 'draw'} +⭐${awarded.toString()} soulbound points`
  return `${winner === 1 ? 'you win 🏆' : 'draw'}, but +⭐0 points — this pair already earned points today (same-pair once/day) or the ⭐30/day cap is reached. Challenge a different ghost, or rematch tomorrow (UTC).`
}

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
  const [selected, setSelected] = useState<string>()
  const [audioOn, setAudioOn] = useState(() => localStorage.getItem('tavernfc.commentary-audio') === '1')
  const [showResult, setShowResult] = useState(false)
  const [txPhase, setTxPhase] = useState<'wallet' | 'confirming'>()
  const [txTimedOut, setTxTimedOut] = useState(false)
  const [busyKey, setBusyKey] = useState(0)
  const handled = useRef<string>()
  const attempt = useRef(0)
  // Reveal context captured at send time: by the time the receipt lands the
  // pending battle may already be cleared, which used to lose the result.
  const revealCtx = useRef<{ battleId: bigint; outcome: BattleOutcome; defender: string; nonce: bigint }>()

  const enabled = mode === 'wallet' && !!address && !!CARDS_ADDRESS
  const countQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostCount', chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const ghostOffset = countQ.data !== undefined && countQ.data > 50n ? countQ.data - 50n : 0n
  const teamsQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostTeams', args: [ghostOffset, 50n], chainId: ARC_CHAIN_ID, query: { enabled: enabled && countQ.data !== undefined, refetchInterval: 20_000 } })
  const mineQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'ghostTeamOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const pendingQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'pendingBattleOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 10_000 } })
  const nonceQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleNonce', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled } })
  const recordQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'battleRecordOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
  const pointsQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'pointsOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 20_000 } })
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
    // Free soulbound core only: premium collectibles never enter a ghost
    // team (contract reverts them too); treat such a lineup as incomplete.
    if (cards.some((c) => !c?.tokenId || c.premium) || !coach?.tokenId || coach.premium) return null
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
  // Arc makes ~2 blocks/sec, so the 250-block reveal window is only ~2
  // minutes. An expired pending battle must NOT block a new challenge:
  // startBattle forfeits it onchain first (verified by simulateContract).
  const blocksLeft = battle && currentBlock !== undefined ? battle.commitBlock + 250n - currentBlock : undefined
  const pendingBlocking = pendingId !== undefined && !revealExpired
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
      { players: [...battle.challengerTemplates], levels: [...battle.challengerLevels], coachTemplate: battle.challengerCoach, formation: battle.challengerFormation },
      { players: [...battle.defenderTemplates], levels: [...battle.defenderLevels], coachTemplate: battle.defenderCoach, formation: battle.defenderFormation })
  }, [battle, secret, futureHash, pendingId])

  const defenderName = defenderTeamQ.data?.[2] ? defenderTeamQ.data[0] : battle ? short(battle.defender) : ''
  const commentary = useMemo(() => outcome && battle
    ? battleCommentary(outcome, [...battle.challengerTemplates], [...battle.defenderTemplates], 'Your Tavern', defenderName || 'the Ghosts')
    : [], [outcome, battle, defenderName])
  const playbackDone = Boolean(outcome && shownRounds >= outcome.rounds.length)
  const currentLine = commentary[Math.min(shownRounds, commentary.length - 1)]

  useEffect(() => {
    if (opponents[0] && !opponents.some((g) => g.owner === selected)) setSelected(opponents[0].owner)
  }, [opponents, selected])
  useEffect(() => {
    if (!playing || !outcome) return
    if (shownRounds >= outcome.rounds.length) { setPlaying(false); setShowResult(true); return }
    const t = setTimeout(() => setShownRounds((n) => n + 1), 1400)
    return () => clearTimeout(t)
  }, [playing, shownRounds, outcome])
  useEffect(() => {
    if (!audioOn || !playing || !currentLine) return
    speakCommentary(currentLine.text, currentLine.goal)
  }, [audioOn, playing, shownRounds, currentLine])
  useEffect(() => () => stopCommentary(), [])

  const refetchAll = () => Promise.race([
    Promise.all([countQ.refetch(), teamsQ.refetch(), mineQ.refetch(), pendingQ.refetch(), nonceQ.refetch(), recordQ.refetch(), pointsQ.refetch(), battleQ.refetch()]),
    new Promise((r) => setTimeout(r, 15_000)),
  ])

  async function send(label: string, fn: () => Promise<unknown>) {
    const myAttempt = ++attempt.current
    setError(undefined); setTxTimedOut(false); setBusy(true); setAction(label); setTxPhase('wallet'); setBusyKey((k) => k + 1)
    try {
      if (chainId !== ARC_CHAIN_ID) await switchChainAsync({ chainId: ARC_CHAIN_ID })
      await fn()
      if (attempt.current !== myAttempt) return
      setTxPhase('confirming')
    } catch (e) {
      if (attempt.current !== myAttempt) return
      setBusy(false); setTxPhase(undefined)
      const t = battleError(e)
      if (!t.startsWith('Transaction cancelled')) setError(t)
    }
  }

  // Watchdog: a hung wallet prompt or a receipt that never resolves must
  // not trap the UI on CONFIRMING forever (same guard as the daily pack).
  useEffect(() => {
    if (!busy || !txPhase) return
    const ms = txPhase === 'confirming' ? 120_000 : 90_000
    const t = setTimeout(() => {
      attempt.current += 1
      setBusy(false); setTxPhase(undefined); setTxTimedOut(true)
      setError(txPhase === 'confirming'
        ? 'Confirmation is taking unusually long. The transaction may still land — tap Check status before retrying, so you do not pay gas twice.'
        : 'Wallet took too long to respond. Nothing was sent — close this and try again.')
      if (txPhase === 'wallet') reset()
      void refetchAll()
    }, ms)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyKey, txPhase])

  const checkStatus = async () => {
    setError(undefined)
    const [, pending] = await Promise.allSettled([receipt.refetch(), pendingQ.refetch(), refetchAll()])
    if (pending.status === 'fulfilled' && !pending.value.data?.[0]) setTxTimedOut(false)
  }

  useEffect(() => {
    if (!hash || handled.current === hash) return
    if (receipt.isError) {
      handled.current = hash
      setBusy(false); setTxPhase(undefined); setTxTimedOut(true)
      setError('Could not confirm the transaction (network/RPC error). Tap Check status — if it landed, the battle clears; if not, retry the confirm.')
      void refetchAll()
      return
    }
    if (!receipt.isSuccess) return
    handled.current = hash
    void (async () => {
      const ctx = revealCtx.current
      const reverted = receipt.data?.status === 'reverted'
      if (reverted) {
        setTxTimedOut(true)
        setError(action === 'reveal'
          ? 'Confirm reverted onchain — most likely the 250-block (~2 minute) reveal window expired. Expire the battle below to free your slot, or commit a new battle and the old one forfeits automatically.'
          : 'The transaction reverted onchain. Check the battle status below and try again.')
      } else if (action === 'reveal' && (ctx || (outcome && pendingId !== undefined && battle))) {
        const resOutcome = ctx?.outcome ?? outcome!
        const resBattleId = ctx?.battleId ?? pendingId!
        const resDefender = ctx?.defender ?? battle!.defender
        const resNonce = ctx?.nonce ?? battle!.nonce
        // Actual award from the receipt logs: a same-pair rematch today (or
        // the daily cap) awards 0 even on a win — show that, not +10.
        let pointsAwarded = 0n
        try {
          for (const log of parseEventLogs({ abi: cardsAbi, eventName: 'PointsAwarded', logs: receipt.data?.logs ?? [] })) {
            if (address && log.args.player.toLowerCase() === address.toLowerCase()) pointsAwarded += log.args.amount
          }
        } catch { /* fall through with 0; points refetch below shows balance */ }
        setRecorded({ battleId: resBattleId, hash, outcome: resOutcome, defender: resDefender, pointsAwarded }); setShowResult(true)
        if (address) localStorage.removeItem(battleKey(address, resNonce))
      }
      if (!reverted) { setTxTimedOut(false); setError(undefined) }
      if (!reverted && (action === 'expire' || action === 'start')) {
        setShowResult(false); setRecorded(undefined); revealCtx.current = undefined
      }
      await refetchAll()
      setBusy(false); setTxPhase(undefined); reset()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess, receipt.isError, hash, action])

  const saveGhost = () => lineup && send('save', () => writeContractAsync({
    address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'saveGhostTeam',
    args: [lineup.tokenIds, lineup.coachTokenId, lineup.formationCode], chainId: ARC_CHAIN_ID,
  }))

  const challenge = (defender: Address) => {
    if (!address) return
    if (nonceQ.data === undefined) {
      setError('Battle nonce has not loaded yet (network). Wait a second or tap Check status, then commit again.')
      void nonceQ.refetch()
      return
    }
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
    if (!secret || !outcome || pendingId === undefined || !battle) return
    revealCtx.current = { battleId: pendingId, outcome, defender: battle.defender, nonce: battle.nonce }
    void send('reveal', () => writeContractAsync({
      address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'revealBattle',
      args: [pendingId, secret, outcome.homeGoals, outcome.awayGoals], chainId: ARC_CHAIN_ID,
    }))
  }

  const expire = () => pendingId !== undefined && send('expire', () => writeContractAsync({
    address: CARDS_ADDRESS!, abi: cardsAbi, functionName: 'expireBattle',
    args: [pendingId], chainId: ARC_CHAIN_ID,
  }))

  const kickOff = () => { setShowResult(false); setShownRounds(0); setPlaying(true) }
  const skipPlayback = () => { stopCommentary(); setPlaying(false); setShownRounds(outcome?.rounds.length ?? 10); setShowResult(true) }
  const toggleAudio = () => setAudioOn((v) => { localStorage.setItem('tavernfc.commentary-audio', v ? '0' : '1'); if (v) stopCommentary(); return !v })
  const record = recordQ.data

  return (
    <section className="panel mb-6 p-5 sm:p-6" aria-labelledby="ghost-arena">
      <div className="mb-1 flex items-center gap-2">
        <Ghost size={22} className="text-gold-hi" aria-hidden />
        <h2 id="ghost-arena" className="font-display text-xl font-extrabold text-cream">Arena — Ghost Battle</h2>
      </div>
      <p className="max-w-3xl text-sm text-parchment/75">
        One flow: <strong className="text-cream">choose a ghost → commit onchain → kick off</strong> the
        offchain replay with English commentary → confirm the final result onchain. Win = ⭐10 soulbound points, draw = ⭐3 each, loss = 0 and you pay nothing — no stake, not gambling. Anti-farm: the same pair only earns points once per UTC day (cap ⭐30/day), so a same-ghost rematch today can win the match yet award +⭐0 — challenge a different ghost for points. Points upgrade your players onchain. Only free soulbound cards can be fielded — premium cards are optional collectible/tradable extras and cannot enter the Arena. The contract locks
        both snapshots and <strong className="text-cream">recomputes the score itself</strong> — a fake result reverts.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide">
        {['1 CHOOSE GHOST', '2 COMMIT ONCHAIN', '3 KICK OFF', '4 CONFIRM RESULT'].map((step, i) => (
          <span key={step} className={`rounded-full px-3 py-1.5 ${(!battle && i < 2) || (battle && !playbackDone && i === 2) || (playbackDone && i === 3) ? 'bg-gold text-black' : 'bg-black/35 text-parchment/65'}`}>{step}</span>
        ))}
        <button type="button" onClick={toggleAudio} aria-pressed={audioOn}
          className="ml-auto flex min-h-[44px] items-center gap-2 rounded-full bg-black/35 px-3 text-parchment/80">
          {audioOn ? <Volume2 size={16} /> : <VolumeX size={16} />} COMMENTARY {audioOn ? 'ON' : 'OFF'}
        </button>
      </div>
      {mode === 'demo' || !address ? (
        <p className="mt-4 rounded-lg border border-gold/25 bg-black/30 px-4 py-3 text-sm text-parchment/80">
          Ghost battles need a connected wallet on Arc Testnet. Connect a wallet, save your ghost, then pick an opponent here.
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
                    {myGhost.playerTemplates.map((t, i) => `${SLOT_LABELS[i]} ${PLAYER_TEMPLATES[t]?.name} Lv${myGhost.playerLevels[i]}`).join(' · ')}
                  </p>
                  <p className="font-mono text-[11px] text-parchment/50">snapshot {myGhost.snapshotHash.slice(0, 18)}…</p>
                  {ghostStale && <p className="text-ember">Your current lineup differs from the saved ghost. Save again to update it; locked battles keep the old snapshot.</p>}
                </div>
              ) : (
                <p className="text-sm text-parchment/75">No ghost team saved yet. Save your current legal five + coach (free soulbound cards only) so others can challenge you, and so you can challenge them.</p>
              )}
              {record && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-parchment/75">
                  <Trophy size={14} className="text-gold-hi" aria-hidden />
                  Ghost record: {record[0].toString()}W · {record[1].toString()}L · {record[2].toString()}D · ⭐ {(pointsQ.data ?? 0n).toString()} soulbound points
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
              {pendingQ.isLoading || (pendingId !== undefined && battleQ.isLoading) ? <Spinner /> : pendingQ.isError || battleQ.isError ? (
                <div className="space-y-2 text-sm text-parchment/85">
                  <p className="text-ember">Could not read your pending battle from Arc Testnet (network/RPC).</p>
                  <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-sm" onClick={() => void checkStatus()}>CHECK STATUS / RETRY</button>
                </div>
              ) : !battle ? (
                <p className="text-sm text-parchment/75">No pending battle. Challenge a ghost team below — one pending battle at a time.</p>
              ) : (
                <div className="space-y-2 text-sm text-parchment/85">
                  <p>Battle #{pendingId?.toString()} vs <strong className="text-cream">{defenderName}</strong> · committed at block {battle.commitBlock.toString()}</p>
                  {!revealExpired && blocksLeft !== undefined && blocksLeft > 0n && (
                    <p className="rounded-lg border border-gold/30 bg-black/35 px-3 py-2 text-[13px] text-gold-hi" role="status">
                      ⏱ Confirm deadline: {blocksLeft.toString()} blocks left (~{Math.max(1, Math.round(Number(blocksLeft) / 2))} sec on Arc).
                      Kick off, skip if needed, and confirm before it expires.
                    </p>
                  )}
                  <p className="text-parchment/65">
                    Your locked five: {battle.challengerTemplates.map((t) => PLAYER_TEMPLATES[t]?.name).join(', ')}<br />
                    Their locked five: {battle.defenderTemplates.map((t) => PLAYER_TEMPLATES[t]?.name).join(', ')}
                  </p>
                  {!secret ? (
                    <p className="text-ember">The battle secret is not on this device, so this battle cannot be revealed here. After the reveal window it can be expired as a forfeit.</p>
                  ) : !revealReady ? (
                    <p className="flex items-center gap-2"><Spinner /> Waiting for the next blocks — the seed needs a block hash nobody knew when you committed.</p>
                  ) : revealExpired ? (
                    <div className="space-y-2">
                      <p className="text-ember">Reveal window expired (250 blocks ≈ 2 minutes on Arc) — this battle can no longer be confirmed. Expire it to free your slot, or just commit a new battle below and this one forfeits automatically.</p>
                      <button type="button" disabled={busy} className="btn-gold min-h-[52px] w-full rounded-lg px-4 text-sm disabled:opacity-50" onClick={() => void expire()}>
                        {busy && action === 'expire' ? (txPhase === 'wallet' ? 'CONFIRM IN WALLET…' : 'EXPIRING…') : 'EXPIRE BATTLE & FREE SLOT'}
                      </button>
                    </div>
                  ) : !outcome ? (
                    <p className="flex items-center gap-2"><Spinner /> Deriving the battle seed from the future block hash…</p>
                  ) : (
                    <>
                      <GhostPitch outcome={outcome} homeTemplates={[...battle.challengerTemplates]} awayTemplates={[...battle.defenderTemplates]}
                        homeName="Your Tavern" awayName={defenderName || 'Ghosts'} shownRounds={shownRounds} playing={playing} />
                      <div className="rounded-lg bg-black/40 px-4 py-3 text-center">
                        <div className="font-display text-3xl font-black text-cream">
                          {shownRounds === 0 ? '– : –' : `${outcome.rounds[shownRounds - 1].homeScore} : ${outcome.rounds[shownRounds - 1].awayScore}`}
                        </div>
                        <div className="text-xs tracking-wider text-parchment/60">
                          {shownRounds === 0 ? '10 rounds, replayable from the seed' : `after round ${shownRounds} of 10`}
                        </div>
                      </div>
                      {currentLine && (
                        <div className="rounded-lg border border-gold/25 bg-black/35 px-4 py-3" aria-live="polite">
                          <div className="text-[11px] font-extrabold tracking-widest text-gold">COMMENTARY · {playbackDone ? '90' : currentLine.minute}&apos;</div>
                          <p className="mt-1 text-[15px] leading-relaxed text-cream">{playbackDone ? commentary[commentary.length - 1]?.text : currentLine.text}</p>
                        </div>
                      )}
                      {shownRounds > 0 && (
                        <ul className="max-h-36 space-y-1 overflow-y-auto text-[13px] text-parchment/70">
                          {commentary.slice(1, shownRounds + 1).map((line) => (
                            <li key={line.round}><span className="text-gold-hi">{line.minute}&apos;</span> {line.text}</li>
                          ))}
                        </ul>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {!playing && !playbackDone && (
                          <button type="button" className="btn-gold flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-lg px-5 text-base" onClick={kickOff}>
                            <Play size={18} aria-hidden /> KICK OFF
                          </button>
                        )}
                        {playing && (
                          <button type="button" className="btn-ghost flex min-h-[48px] items-center gap-2 rounded-lg px-4 text-sm" onClick={skipPlayback}>
                            <FastForward size={16} aria-hidden /> SKIP TO FULL TIME
                          </button>
                        )}
                        {playbackDone && (
                          <>
                            <button type="button" className="btn-ghost flex min-h-[48px] items-center gap-2 rounded-lg px-4 text-sm" onClick={kickOff}>
                              <RotateCcw size={15} aria-hidden /> REPLAY
                            </button>
                            <button type="button" className="btn-gold min-h-[48px] flex-1 rounded-lg px-4 text-sm" onClick={() => setShowResult(true)}>
                              {revealExpired ? 'BATTLE EXPIRED — FREE SLOT' : 'CONFIRM RESULT ONCHAIN'}
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-parchment/55">
                        Replay is deterministic from the locked seed + snapshots. At full time a popup asks you
                        to confirm the final score onchain; the contract recomputes it and rejects a fake score.
                      </p>
                    </>
                  )}
                  {revealExpired && !secret && (
                    <button type="button" disabled={busy} className="btn-gold min-h-[52px] w-full rounded-lg px-4 text-sm disabled:opacity-50" onClick={() => void expire()}>
                      {busy && action === 'expire' ? (txPhase === 'wallet' ? 'CONFIRM IN WALLET…' : 'EXPIRING…') : 'EXPIRE BATTLE & FREE SLOT'}
                    </button>
                  )}
                </div>
              )}
              {recorded && (
                <div className="mt-3 rounded-lg border border-moss/50 bg-moss/10 px-4 py-3 text-sm text-parchment/90" role="status">
                  <p>
                    Battle #{recorded.battleId.toString()} recorded onchain:{' '}
                    <strong className="text-cream">{recorded.outcome.homeGoals}:{recorded.outcome.awayGoals}</strong>{' '}
                    {'— ' + pointsText(recorded.outcome.winner, recorded.pointsAwarded)}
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
            {countQ.isLoading || teamsQ.isLoading ? <Spinner /> : countQ.isError || teamsQ.isError ? (
              <div className="rounded-lg border border-gold/25 bg-black/30 px-4 py-3 text-sm text-parchment/80">
                <p className="text-ember">Could not load ghost opponents from Arc Testnet (network/RPC).</p>
                <button type="button" className="btn-ghost mt-2 min-h-[44px] rounded-lg px-4 text-sm" onClick={() => void refetchAll()}>RETRY</button>
              </div>
            ) : opponents.length === 0 ? (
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
                    <div key={g.owner} className={`panel-inner flex gap-3 p-4 ${selected === g.owner ? 'outline outline-2 outline-gold' : ''}`}>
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
                          {g.playerTemplates.map((t, s) => `${SLOT_LABELS[s]} ${PLAYER_TEMPLATES[t]?.name} Lv${g.playerLevels[s]} (${PLAYER_TEMPLATES[t]?.rarity})`).join(' · ')}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" aria-pressed={selected === g.owner}
                            className="btn-ghost min-h-[44px] rounded-lg px-4 text-sm" onClick={() => setSelected(g.owner)}>
                            {selected === g.owner ? 'SELECTED ✓' : 'CHOOSE GHOST'}
                          </button>
                          <button type="button" disabled={busy || !myGhost || pendingBlocking || nonceQ.data === undefined || selected !== g.owner}
                            className="btn-gold flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm disabled:opacity-40"
                            onClick={() => challenge(g.owner)}>
                            <Swords size={15} aria-hidden /> {busy && action === 'start' ? 'COMMITTING…' : 'COMMIT ONCHAIN'}
                          </button>
                        </div>
                        {!myGhost && <p className="mt-1 text-xs text-parchment/55">Save your ghost team first.</p>}
                        {pendingBlocking && <p className="mt-1 text-xs text-parchment/55">Finish your pending battle first (kick off → confirm, before the ~2 minute deadline).</p>}
                        {pendingId !== undefined && revealExpired && <p className="mt-1 text-xs text-gold-hi">Your old battle expired — committing now forfeits it automatically and starts fresh.</p>}
                        {nonceQ.data === undefined && <p className="mt-1 text-xs text-parchment/55">Loading battle nonce…</p>}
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

      {showResult && (recorded || (outcome && playbackDone)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Battle result"
          onClick={() => setShowResult(false)}>
          <div className="panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button type="button" aria-label="Close result" className="btn-ghost flex h-11 w-11 items-center justify-center rounded-full" onClick={() => setShowResult(false)}><X size={18} /></button>
            </div>
            <div className="text-xs font-extrabold tracking-widest text-gold">{recorded ? 'RESULT RECORDED ONCHAIN' : revealExpired ? 'BATTLE EXPIRED' : 'FULL TIME — CONFIRM RESULT'}</div>
            <div className="mt-2 font-display text-5xl font-black text-cream">
              {(recorded?.outcome ?? outcome)!.homeGoals} : {(recorded?.outcome ?? outcome)!.awayGoals}
            </div>
            <p className="mt-2 text-sm text-parchment/80">
              {pointsText((recorded?.outcome ?? outcome)!.winner, recorded?.pointsAwarded)}
              {recorded ? ' · verified by the contract.' : revealExpired ? ' · The 250-block (~2 minute) confirm window passed, so this score can no longer be recorded.' : ' · The contract will recompute this score from the locked seed.'}
            </p>
            {!recorded && !revealExpired && blocksLeft !== undefined && blocksLeft > 0n && (
              <p className="mt-2 text-[13px] font-bold text-gold-hi" role="status">⏱ {blocksLeft.toString()} blocks left (~{Math.max(1, Math.round(Number(blocksLeft) / 2))} sec) to confirm.</p>
            )}
            {!recorded && busy && (action === 'reveal' || action === 'expire') && (
              <p className="mt-4 flex items-center justify-center gap-2 text-sm text-parchment/85" role="status">
                <Spinner /> {txPhase === 'wallet' ? 'Confirm in your wallet…' : 'Confirming on Arc Testnet…'}
                {hash && <a className="text-gold-hi underline-offset-2 hover:underline" href={txUrl(hash)} target="_blank" rel="noopener noreferrer">view tx ↗</a>}
              </p>
            )}
            {!recorded && error && <div className="mt-4 text-left"><ErrorNote>{error}</ErrorNote></div>}
            {recorded ? (
              <a className="btn-gold mt-4 flex min-h-[52px] items-center justify-center rounded-lg px-5" href={txUrl(recorded.hash)} target="_blank" rel="noopener noreferrer">VIEW RESULT TRANSACTION ↗</a>
            ) : revealExpired ? (
              <button type="button" disabled={busy} className="btn-gold mt-4 min-h-[56px] w-full rounded-lg px-5 text-base disabled:opacity-50" onClick={() => void expire()}>
                {busy && action === 'expire' ? (txPhase === 'wallet' ? 'CONFIRM IN WALLET…' : 'EXPIRING…') : 'EXPIRE BATTLE & FREE SLOT'}
              </button>
            ) : (
              <button type="button" disabled={busy} className="btn-gold mt-4 min-h-[56px] w-full rounded-lg px-5 text-base disabled:opacity-50" onClick={reveal}>
                {busy && action === 'reveal' ? (txPhase === 'wallet' ? 'CONFIRM IN WALLET…' : 'CONFIRMING ONCHAIN…') : error || txTimedOut ? 'RETRY CONFIRM RESULT' : 'CONFIRM FINAL RESULT ONCHAIN'}
              </button>
            )}
            {!recorded && txTimedOut && !busy && (
              <button type="button" className="btn-ghost mt-2 min-h-[48px] w-full rounded-lg px-5 text-sm" onClick={() => void checkStatus()}>
                CHECK STATUS FIRST
              </button>
            )}
            {outcome && !recorded && !revealExpired && (
              <button type="button" disabled={busy} className="btn-ghost mt-2 min-h-[48px] w-full rounded-lg px-5 text-sm disabled:opacity-50" onClick={kickOff}>
                REPLAY BATTLE
              </button>
            )}
            <button type="button" className="btn-ghost mt-2 min-h-[48px] w-full rounded-lg px-5 text-sm" onClick={() => setShowResult(false)}>
              CLOSE
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 flex gap-2 rounded-lg border border-gold/20 bg-black/25 px-4 py-3 text-[13px] leading-relaxed text-parchment/70">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-gold-hi" aria-hidden />
        <p>
          Honest limits: the defender is offline — this is async PvC against a frozen snapshot, not live PvP.
          Scoring uses base stats + onchain player levels (+1/stat per level, cap +10); offchain coach XP does not count. Points are soulbound — they cannot be transferred, sold or wagered — with a same-pair once-per-day and 30/day cap against farming. Ghost teams are free soulbound cards only: premium collectibles are rejected by the contract, so money cannot buy Arena strength. A snapshot stays as saved until
          its owner re-saves. Abandoning a battle is a forfeit loss after
          the reveal window, not a free re-roll. One starter/daily claim per wallet limits farming but is not
          Sybil-proof identity.
        </p>
      </div>
    </section>
  )
}
