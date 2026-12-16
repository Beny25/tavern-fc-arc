import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount, usePublicClient, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { ARC_FAUCET_URL, friendlyError } from '@/lib/friendlyError'

export { friendlyError }

export type ClaimPhase = 'idle' | 'switching' | 'wallet' | 'confirming' | 'success' | 'error'

/** Sends `claimStarterPack()` on Arc Testnet. Every phase reflects real wallet / chain state. */
export function useStarterClaim(onConfirmed: () => void | Promise<void>) {
  const { address, chainId } = useAccount()
  const publicClient = usePublicClient({ chainId: ARC_CHAIN_ID })
  const { switchChainAsync } = useSwitchChain()
  const { writeContractAsync, data: hash, reset } = useWriteContract()
  const receipt = useWaitForTransactionReceipt({ hash, chainId: ARC_CHAIN_ID })
  const [phase, setPhase] = useState<ClaimPhase>('idle')
  const [error, setError] = useState<string>()
  const handled = useRef<string>()
  const attempt = useRef(0)

  const claim = useCallback(async () => {
    if (!CARDS_ADDRESS) return
    const myAttempt = ++attempt.current
    setError(undefined)
    try {
      if (chainId !== ARC_CHAIN_ID) {
        setPhase('switching')
        await switchChainAsync({ chainId: ARC_CHAIN_ID })
      }
      if (attempt.current !== myAttempt) return
      // Preflight via the app RPC (rpc.testnet.arc.io): specific reasons
      // instead of a generic wallet failure after signing.
      if (address && publicClient) {
        const [claimed, balance] = await Promise.all([
          publicClient.readContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'hasClaimedStarterPack', args: [address] }),
          publicClient.getBalance({ address }),
        ])
        if (attempt.current !== myAttempt) return
        if (claimed) throw new Error('StarterPackAlreadyClaimed')
        if (balance === 0n) throw new Error(`insufficient funds: 0 testnet USDC for gas, faucet ${ARC_FAUCET_URL}`)
      }
      setPhase('wallet')
      await writeContractAsync({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'claimStarterPack', chainId: ARC_CHAIN_ID })
      if (attempt.current !== myAttempt) return
      setPhase('confirming')
    } catch (e) {
      if (attempt.current !== myAttempt) return
      const text = friendlyError(e)
      setPhase(text.startsWith('Transaction cancelled') ? 'idle' : 'error')
      setError(text.startsWith('Transaction cancelled') ? undefined : text)
    }
  }, [address, chainId, publicClient, switchChainAsync, writeContractAsync])

  useEffect(() => {
    if (phase !== 'confirming' || !hash || handled.current === hash) return
    if (receipt.isError) {
      handled.current = hash
      void (async () => {
        await Promise.resolve()
        setPhase('error')
        setError('Could not confirm the claim (network/RPC error). Check your collection — if the pack landed it is already there; otherwise retry.')
      })()
      return
    }
    if (!receipt.isSuccess) return
    handled.current = hash
    void (async () => {
      if (receipt.data?.status === 'reverted') {
        setPhase('error')
        setError('Claim reverted onchain. This wallet may already have claimed its starter pack — check your collection.')
        return
      }
      try {
        await onConfirmed()
        setPhase('success')
      } catch {
        setPhase('error')
        setError('Claim landed, but refreshing your roster failed. Refresh the page to see your cards.')
      }
    })()
  }, [receipt.isSuccess, receipt.isError, receipt.data?.status, phase, onConfirmed, hash])

  // Watchdog: hung wallet prompt / receipt must not trap the claim UI.
  useEffect(() => {
    if (phase !== 'switching' && phase !== 'wallet' && phase !== 'confirming') return
    const t = setTimeout(() => {
      attempt.current += 1
      if (phase !== 'confirming') reset()
      setPhase('error')
      setError(phase === 'confirming'
        ? 'Confirmation is taking unusually long. The claim may still land — check your collection before retrying, so you do not pay gas twice.'
        : 'Wallet took too long to respond. Check your collection, then try again.')
    }, phase === 'confirming' ? 120_000 : 90_000)
    return () => clearTimeout(t)
  }, [phase, reset])

  const resetClaim = useCallback(() => {
    attempt.current += 1
    reset()
    setPhase('idle')
    setError(undefined)
  }, [reset])

  return {
    claim,
    phase,
    error,
    hash,
    reset: resetClaim,
  }
}
