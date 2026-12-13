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

  const claim = useCallback(async () => {
    if (!CARDS_ADDRESS) return
    setError(undefined)
    try {
      if (chainId !== ARC_CHAIN_ID) {
        setPhase('switching')
        await switchChainAsync({ chainId: ARC_CHAIN_ID })
      }
      setPhase('wallet')
      await writeContractAsync({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'claimStarterPack', chainId: ARC_CHAIN_ID })
      setPhase('confirming')
    } catch (e) {
      const text = friendlyError(e)
      setPhase(text.startsWith('Transaction cancelled') ? 'idle' : 'error')
      setError(text.startsWith('Transaction cancelled') ? undefined : text)
    }
  }, [chainId, switchChainAsync, writeContractAsync])

  useEffect(() => {
    if (receipt.isSuccess && phase === 'confirming' && hash && handled.current !== hash) {
      handled.current = hash
      void Promise.resolve(onConfirmed()).then(() => setPhase('success'))
    }
  }, [receipt.isSuccess, phase, onConfirmed, hash])

  const resetClaim = useCallback(() => {
    reset()
    setPhase('idle')
    setError(undefined)
  }, [reset])

  const failed = phase === 'confirming' && receipt.isError
  return {
    claim,
    phase: (failed ? 'error' : phase),
    error: failed ? friendlyError(receipt.error) : error,
    hash,
    reset: resetClaim,
  }
}
