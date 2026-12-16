import { useCallback, useEffect, useRef, useState } from 'react'
import { useAccount, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'

export type ClaimPhase = 'idle' | 'switching' | 'wallet' | 'confirming' | 'success' | 'error'

/** Human-readable text for wallet/RPC errors. */
export function friendlyError(err: unknown): string {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase()
  if (msg.includes('user rejected') || msg.includes('user denied') || msg.includes('rejected the request')) return 'Transaction cancelled in your wallet.'
  if (msg.includes('insufficient funds') || msg.includes('exceeds balance')) return 'Not enough testnet USDC for gas. Use "Get test USDC" in the sidebar, then try again.'
  if (msg.includes('starterpackalreadyclaimed') || msg.includes('already claimed')) return 'This wallet has already claimed its starter pack.'
  if (msg.includes('chain') && msg.includes('switch')) return 'Could not switch to Arc Testnet. Switch networks in your wallet and try again.'
  if (msg.includes('network') || msg.includes('timeout') || msg.includes('fetch')) return 'Network issue. Check your connection and retry.'
  if (msg.includes('revealtooearly')) return 'Too early to reveal — wait a few seconds, then reveal.'
  if (msg.includes('revealwindowexpired')) return 'Reveal window expired. That pack is forfeited; commit again today.'
  if (msg.includes('dailypackalreadycommittedtoday')) return 'A daily pack is already committed today. Check status, then reveal it.'
  if (msg.includes('nopendingdailypack')) return 'No committed daily pack found. Commit first, then reveal.'
  if (msg.includes('badsecret')) return 'Secret does not match this pack. Reveal on the device that committed.'
  if (msg.includes('starterpackrequired')) return 'Claim the starter pack first, then the daily pack unlocks.'
  if (msg.includes('reverted')) return 'The transaction reverted onchain. Nothing was claimed.'
  return 'Something went wrong. Please try again.'
}

/** Sends `claimStarterPack()` on Arc Testnet. Every phase reflects real wallet / chain state. */
export function useStarterClaim(onConfirmed: () => void | Promise<void>) {
  const { chainId } = useAccount()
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
  }, [chainId, switchChainAsync, writeContractAsync])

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
