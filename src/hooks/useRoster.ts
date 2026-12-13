import { useMemo } from 'react'
import { useReadContract } from 'wagmi'
import type { Address } from 'viem'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import type { OwnedCard } from '@/game/types'
import { ARC_CHAIN_ID, CARDS_ADDRESS, RARITY_BY_INDEX, cardsAbi } from '@/lib/contract'

export type RosterStatus = 'idle' | 'loading' | 'ready' | 'error' | 'no-contract'

export interface Roster {
  cards: OwnedCard[]
  /** Onchain `hasClaimedStarterPack` for wallet mode, local flag for demo mode. */
  claimed: boolean
  status: RosterStatus
  error?: string
  /** Re-reads from chain. Resolves true when at least one card is visible. */
  refetch: () => Promise<boolean>
}

/** Fixed demo starter (mirrors the contract's starter pack). Demo cards are NOT onchain. */
export const DEMO_STARTER: OwnedCard[] = [
  ...[0, 1, 2, 3, 4, 5].map((id): OwnedCard => ({ instanceId: `demo-p${id}`, kind: 'player', templateId: id, rarity: 'Common', source: 'demo' })),
  ...[0, 1].map((id): OwnedCard => ({ instanceId: `demo-c${id}`, kind: 'coach', templateId: id, rarity: 'Common', source: 'demo' })),
]

export function useOnchainRoster(address: Address | undefined, enabled: boolean): Roster {
  const on = enabled && !!address && !!CARDS_ADDRESS
  const claimedQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'hasClaimedStarterPack', args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID, query: { enabled: on },
  })
  const cardsQ = useReadContract({
    address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'cardsOfOwner', args: address ? [address] : undefined,
    chainId: ARC_CHAIN_ID, query: { enabled: on },
  })

  const cards = useMemo<OwnedCard[]>(() => {
    if (!cardsQ.data) return []
    const [ids, recs, levels] = cardsQ.data
    const out: OwnedCard[] = []
    ids.forEach((id, i) => {
      const rec = recs[i]
      const kind = rec.kind === 0 ? 'player' : rec.kind === 1 ? 'coach' : null
      const exists = kind === 'player' ? getPlayerTemplate(rec.templateId) : kind === 'coach' ? getCoachTemplate(rec.templateId) : undefined
      const rarity = RARITY_BY_INDEX[rec.rarity]
      if (!kind || !exists || !rarity) return
      out.push({ instanceId: `chain-${id.toString()}`, kind, templateId: rec.templateId, rarity, source: 'onchain', tokenId: id.toString(), premium: rec.premium, level: levels?.[i] ?? 1 })
    })
    return out.sort((a, b) => Number(BigInt(a.tokenId ?? '0') - BigInt(b.tokenId ?? '0')))
  }, [cardsQ.data])

  const status: RosterStatus = !CARDS_ADDRESS
    ? 'no-contract'
    : !on
      ? 'idle'
      : claimedQ.isError || cardsQ.isError
        ? 'error'
        : claimedQ.isLoading || cardsQ.isLoading
          ? 'loading'
          : 'ready'

  return {
    cards,
    claimed: claimedQ.data === true,
    status,
    error: (claimedQ.error ?? cardsQ.error)?.message,
    refetch: async () => {
      const [, c] = await Promise.all([claimedQ.refetch(), cardsQ.refetch()])
      return (c.data?.[0].length ?? 0) > 0
    },
  }
}
