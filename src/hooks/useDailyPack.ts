import { useCallback, useEffect, useRef, useState } from 'react'
import { encodeAbiParameters, keccak256, type Address, type Hex } from 'viem'
import { useAccount, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { friendlyError } from './useStarterClaim'

export type DailyPhase = 'idle' | 'switching' | 'wallet' | 'confirming' | 'error'

const secretKey = (address: string, day: bigint) => `tavernfc.daily-secret.${address.toLowerCase()}.${day}`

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

  const enabled = Boolean(address && CARDS_ADDRESS)
  const dayQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'currentDay',
    chainId: ARC_CHAIN_ID, query: { enabled },
  })
  const stateQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'dailyState',
    args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID, query: { enabled },
  })
  const state = stateQ.data
    ? {
        pending: stateQ.data[0], commitDay: stateQ.data[1],
        revealDeadlineBlock: stateQ.data[2], lastDay: stateQ.data[3],
        streak: stateQ.data[4], canCommitToday: stateQ.data[5],
      }
    : undefined
  const today = dayQ.data
  const secret: Hex | undefined =
    address && state?.pending
      ? ((localStorage.getItem(secretKey(address, state.commitDay)) as Hex | null) ?? undefined)
      : undefined

  const send = useCallback(async (action: 'commit' | 'reveal') => {
    if (!address || !CARDS_ADDRESS || today === undefined) return
    setError(undefined)
    try {
      if (chainId !== ARC_CHAIN_ID) {
        setPhase('switching')
        await switchChainAsync({ chainId: ARC_CHAIN_ID })
      }
      setPhase('wallet')
      if (action === 'commit') {
        const sec = newSecret()
        // Store the secret BEFORE sending: losing it forfeits the pack.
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
      setLastAction(action)
      setPhase('confirming')
    } catch (e) {
      const text = friendlyError(e)
      setPhase(text.startsWith('Transaction cancelled') ? 'idle' : 'error')
      setError(text.startsWith('Transaction cancelled') ? undefined : text)
    }
  }, [address, chainId, secret, switchChainAsync, today, writeContractAsync])

  useEffect(() => {
    if (receipt.isSuccess && phase === 'confirming' && hash && handled.current !== hash) {
      handled.current = hash
      void (async () => {
        await Promise.all([stateQ.refetch(), dayQ.refetch()])
        if (lastAction === 'reveal') await onRevealed()
        setPhase('idle')
        reset()
      })()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt.isSuccess, phase, hash, lastAction])

  return {
    state, today, hasSecret: Boolean(secret), phase, error, hash,
    commit: () => send('commit'),
    reveal: () => send('reveal'),
    refetch: () => Promise.all([stateQ.refetch(), dayQ.refetch()]),
    loading: stateQ.isLoading || dayQ.isLoading,
  }
}
