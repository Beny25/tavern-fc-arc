import { describe, expect, test } from 'bun:test'
import {
  WALLET_DISCONNECTED_KEY,
  clearWalletStorage,
  isSuccessfulWalletConnection,
  isWalletConnectionStale,
  isWalletStorageKey,
  normalizeChainId,
  revokeWalletPermission,
  withTimeout,
} from '../src/lib/walletDisconnect'

describe('wallet disconnect storage cleanup', () => {
  test('matches wagmi, ConnectKit and WalletConnect sessions only', () => {
    for (const key of [
      'wagmi.store',
      'wagmi.walletConnect.shimDisconnect',
      'tavernfc.wagmi',
      'connectkit',
      'wc@2:client:0.3//session',
      'walletconnect',
      '@walletconnect/ethereum-provider',
      'WALLETCONNECT_DEEPLINK_CHOICE',
      'ck-recent',
      '@appkit/wallet',
      'w3m-session',
    ]) expect(isWalletStorageKey(key)).toBe(true)

    for (const key of [
      WALLET_DISCONNECTED_KEY,
      'tavernfc.daily-secret.0xabc.1',
      'tavernfc.progress.0xabc',
      'tavern-fc.mode',
    ]) expect(isWalletStorageKey(key)).toBe(false)
  })

  test('removes wallet keys while preserving game data and disconnect mark', () => {
    const values = new Map([
      ['wagmi.store', 'x'],
      ['wc@2:session', 'x'],
      ['tavernfc.progress.0xabc', 'keep'],
      [WALLET_DISCONNECTED_KEY, '1'],
    ])
    const storage = {
      get length() { return values.size },
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => { values.delete(key) },
    }
    expect(clearWalletStorage(storage).sort()).toEqual(['wagmi.store', 'wc@2:session'])
    expect([...values.keys()].sort()).toEqual(['tavernfc.progress.0xabc', WALLET_DISCONNECTED_KEY])
  })
})

describe('wallet disconnect cannot hang', () => {
  test('timeout resolves a silent wallet request', async () => {
    await expect(withTimeout(new Promise(() => undefined), 5)).resolves.toBeUndefined()
  })

  test('revoke is best-effort for unsupported providers', async () => {
    await expect(revokeWalletPermission(null)).resolves.toBe(false)
    await expect(revokeWalletPermission({ request: async () => { throw new Error('unsupported') } })).resolves.toBe(false)
  })
})


describe('wallet connection success and stale state', () => {
  test('only account on Arc Testnet 5042002 counts as success', () => {
    expect(isSuccessfulWalletConnection('0xabc', 5042002, 5042002)).toBe(true)
    expect(isSuccessfulWalletConnection('0xabc', '0x4cef52', 5042002)).toBe(true)
    expect(isSuccessfulWalletConnection('0xabc', 1, 5042002)).toBe(false)
    expect(isSuccessfulWalletConnection(undefined, 5042002, 5042002)).toBe(false)
    expect(normalizeChainId('5042002')).toBe(5042002)
  })

  test('connecting/reconnecting becomes resettable after timeout', () => {
    expect(isWalletConnectionStale('reconnecting', 1_000, 20_999)).toBe(false)
    expect(isWalletConnectionStale('reconnecting', 1_000, 21_000)).toBe(true)
    expect(isWalletConnectionStale('connected', 1_000, 99_000)).toBe(false)
  })
})
