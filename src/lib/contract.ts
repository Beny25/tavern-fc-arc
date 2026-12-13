/**
 * TavernFCCards: the Arc Testnet contract for card ownership.
 * Public Arc Testnet deployment below; VITE_TAVERN_CARDS_ADDRESS can override it.
 * XP, levels and battles are NOT onchain.
 */
import { isAddress, type Address } from 'viem'
import { arcTestnet } from 'viem/chains'
import { buildAddressExplorerUrl, buildTxExplorerUrl, requireChain } from '@/onchain-facts'

export const ARC_CHAIN_ID = arcTestnet.id // 5042002

const raw =
  import.meta.env.VITE_TAVERN_CARDS_ADDRESS ||
  '0xAe8a8D12f0304e48aDBf703678D2D36467eC14b3'
export const CARDS_ADDRESS: Address | undefined = raw && isAddress(raw) ? raw : undefined

/** RPC for reads. Defaults to the endpoint named in the project brief; falls back to the registry. */
export const ARC_RPC_URL: string =
  (import.meta.env.VITE_ARC_TESTNET_RPC_URL) || requireChain(ARC_CHAIN_ID).rpcUrls[0]

export const CHAIN_NAME = requireChain(ARC_CHAIN_ID).name

export const addressUrl = (a: string) => buildAddressExplorerUrl(ARC_CHAIN_ID, a)
export const txUrl = (h: string) => buildTxExplorerUrl(ARC_CHAIN_ID, h)

const cardTuple = {
  type: 'tuple',
  components: [
    { name: 'kind', type: 'uint8' },
    { name: 'templateId', type: 'uint8' },
    { name: 'rarity', type: 'uint8' },
  ],
} as const

export const cardsAbi = [
  { type: 'function', name: 'claimStarterPack', stateMutability: 'nonpayable', inputs: [], outputs: [] },
  { type: 'function', name: 'commitDailyPack', stateMutability: 'nonpayable', inputs: [{ name: 'commitment', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'revealDailyPack', stateMutability: 'nonpayable', inputs: [{ name: 'secret', type: 'bytes32' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'currentDay', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  {
    type: 'function', name: 'dailyState', stateMutability: 'view',
    inputs: [{ name: 'player', type: 'address' }],
    outputs: [
      { name: 'pending', type: 'bool' }, { name: 'commitDay', type: 'uint256' },
      { name: 'revealDeadlineBlock', type: 'uint256' }, { name: 'lastDay', type: 'uint256' },
      { name: 'streak', type: 'uint256' }, { name: 'canCommitToday', type: 'bool' },
    ],
  },
  {
    type: 'function', name: 'hasClaimedStarterPack', stateMutability: 'view',
    inputs: [{ name: 'player', type: 'address' }], outputs: [{ type: 'bool' }],
  },
  {
    type: 'function', name: 'cardsOfOwner', stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [
      { name: 'tokenIds', type: 'uint256[]' },
      { name: 'cards', type: 'tuple[]', components: cardTuple.components },
    ],
  },
] as const

export const RARITY_BY_INDEX = ['Common', 'Rare', 'Epic', 'Legendary'] as const
