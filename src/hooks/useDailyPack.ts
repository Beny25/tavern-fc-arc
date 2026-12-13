import { useCallback, useEffect, useRef, useState } from 'react'
import { encodeAbiParameters, keccak256, type Address, type Hex } from 'viem'
import { useAccount, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { isValidDailySecret, pickDailySecret } from '@/lib/daily'
import { friendlyError } from './useStarterClaim'

export type DailyPhase = 'idle' | 'switching' | 'wallet' | 'confirming' | 'error'

const secretKey = (address: string, day: bigint) => `tavernfc.daily-secret.${address.toLowerCase()}.${day}`

/** Mobile wallets can hang the write promise forever; never trap the UI. */
const WALLET_TIMEOUT_MS = 90_000
const CONFIRM_TIMEOUT_MS = 120_000

function newSecret(): Hex {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return `0x${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}` as Hex
}

/**
 * Free daily soulbound pack, commit-reveal:
 * 1) commitDailyPack(hash of a locally stored secret) — odds cannot be
 *    ground because rarity also mixes a future block hash.
 * 2) revealDailyPack(secret) a couple of blocks later mints the card.
 * Odds fixed in contract: Common 60 / Rare 28 / Epic 10 / Legendary 2.
 * Day-7 streak also mints a Rare coach. Unrevealed packs are forfeited.
 */
export function useDailyPack(onRevealed: () => void | Promise<void>) {
  const { address, chainId } = useAccount()
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, data: hash, reset } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: ARC_CHAIN_ID })
  const [phase, setPhase] = useState<DailyPhase>('idle')
  const [error, setError] = useState<string>()
  const [lastAction, setLastAction] = useState<'commit' | 'reveal'>()
  const handled = useRef<string>()
  const attempt = useRef(0)

  const enabled = Boolean(address && CARDS_ADDRESS)
  const dayQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'currentDay',
    chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 30_000 },
  })
  const stateQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'dailyState',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID, query: { enabled, refetchInterval: 15_000 },
  })
  const state = stateQ.data
    ? {
        pending: stateQ.data[0], commitDay: stateQ.data[1],
        revealDeadlineBlock: stateQ.data[2], lastDay: stateQ.data[3],
        streak: stateQ.data[4], canCommitToday: stateQ.data[5],
      }
    : undefined
  const today = dayQ.data
  const storedSecret = address && state?.pending
    ? localStorage.getItem(secretKey(address, state.commitDay))
    : null
  const secret: Hex | undefined = isValidDailySecret(storedSecret) ? storedSecret : undefined

  const refetch = useCallback(
    () => Promise.all([stateQ.refetch(), dayQ.refetch()]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stateQ.refetch, dayQ.refetch],
  )

  /** Escape hatch: drop busy UI state and re-read onchain truth. */
  const resetBusy = useCallback(() => {
    attempt.current += 1
    reset()
    setPhase('idle')
    setError(undefined)
    void refetch()
  }, [refetch, reset])

  const send = useCallback(async (action: 'commit' | 'reveal') => {
    if (!address || !CARDS_ADDRESS || today === undefined) return
    const myAttempt = ++attempt.current
    setError(undefined)
    try {
      if (chainId !== ARC_CHAIN_ID) {
        setPhase('switching')
        await switchChainAsync({ chainId: ARC_CHAIN_ID })
      }
      if (attempt.current !== myAttempt) return
      setPhase('wallet')
      if (action === 'commit') {
        // Reuse today's secret if one exists: an earlier commit tx may still
        // land late, and a fresh secret would orphan that pack forever.
        const sec = pickDailySecret(localStorage.getItem(secretKey(address, today)), newSecret)
        localStorage.setItem(secretKey(address, today), sec)
        const commitment = keccak256(
          encodeAbiParameters(
            [{ type: 'address' }, { type: 'bytes32' }, { type: 'uint256' }],
            [address as Address, sec, today],
          ),
        )
        await writeContractAsync({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'commitDailyPack', args: [commitment], chainId: ARC_CHAIN_ID })
      } else {
        if (!secret) throw new Error('Secret for this pack is not on this device. The pack cannot be revealed here.')
        await writeContractAsync({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'revealDailyPack', args: [secret], chainId: ARC_CHAIN_ID })
      }
      if (attempt.current !== myAttempt) return
      setLastAction(action)
      setPhase('confirming')
    } catch (e) {
      if (attempt.current !== myAttempt) return
      const text = friendlyError(e)
      setPhase(text.startsWith('Transaction cancelled') ? 'idle' : 'error')
      setError(text.startsWith('Transaction cancelled') ? undefined : text)
      void refetch()
    }
  }, [address, chainId, refetch, secret, switchChainAsync, today, writeContractAsync])

  // Receipt resolved: success, onchain revert, or RPC error — all must
  // release the busy state (previously confirming could spin forever).
  useEffect(() => {
    if (phase !== 'confirming' || !hash || handled.current === hash) return
    if (receipt.isError) {
      handled.current = hash
      setPhase('error')
      setError('Could not confirm the transaction. Check status — if it landed, the button below updates.')
      reset()
      void refetch()
      return
    }
    if (!receipt.isSuccess) return
    handled.current = hash
    void (async () => {
      if (receipt.data?.status === 'reverted') {
        setPhase('error')
        setError(lastAction === 'reveal'
          ? 'Reveal reverted onchain (too early, expired, or wrong secret). Wait a few seconds and check status.'
          : 'Commit reverted onchain. Check status — you may already have a pack committed today.')
      } else {
        if (lastAction === 'reveal' && address && state) {
          localStorage.removeItem(secretKey(address, state.commitDay))
        }
        setPhase('idle')
        if (lastAction === 'reveal') await onRevealed()
      }
      await refetch()
      reset()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess, receipt.isError, phase, hash, lastAction])

  // Watchdog: wallet prompt or confirmation hanging must not trap the UI.
  useEffect(() => {
    if (phase !== 'wallet' && phase !== 'switching' && phase !== 'confirming') return
    const ms = phase === 'confirming' ? CONFIRM_TIMEOUT_MS : WALLET_TIMEOUT_MS
    const t = setTimeout(() => {
      attempt.current += 1
      reset()
      setPhase('error')
      setError('Wallet took too long. Nothing is lost — check status; if the transaction landed, the next step appears here.')
      void refetch()
    }, ms)
    return () => clearTimeout(t)
  }, [phase, refetch, reset])

  const readError = stateQ.isError || dayQ.isError

  return {
    state, today, hasSecret: Boolean(secret), phase, error, hash,
    commit: () => send('commit'),
    reveal: () => send('reveal'),
    refetch,
    resetBusy,
    readError,
    loading: (stateQ.isLoading || dayQ.isLoading) && !readError,
  }
}
