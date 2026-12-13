export const WALLET_DISCONNECTED_KEY = 'tavernfc.wallet-disconnected'

const WALLET_STORAGE_PATTERNS = [
  /^wagmi(?:\.|$)/i,
  /^tavernfc\.wagmi(?:\.|$)/i,
  /^connectkit(?:\.|:|$)/i,
  /^wc@2:/i,
  /^walletconnect/i,
  /^@walletconnect\//i,
  /^WALLETCONNECT_/,
  /^rk-(?:recent|wallet)/i,
]

export function isWalletStorageKey(key: string): boolean {
  if (key === WALLET_DISCONNECTED_KEY) return false
  return WALLET_STORAGE_PATTERNS.some((pattern) => pattern.test(key))
}

type StorageLike = Pick<Storage, 'length' | 'key' | 'removeItem'>

export function clearWalletStorage(storage: StorageLike): string[] {
  const removed: string[] = []
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i)
    if (key && isWalletStorageKey(key)) {
      storage.removeItem(key)
      removed.push(key)
    }
  }
  return removed
}

export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), ms) }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

type ProviderLike = { request?: (args: { method: string; params?: unknown }) => Promise<unknown> }

export async function revokeWalletPermission(provider: unknown): Promise<boolean> {
  const request = (provider as ProviderLike | null)?.request
  if (typeof request !== 'function') return false
  try {
    await withTimeout(request.call(provider, {
      method: 'wallet_revokePermissions',
      params: [{ eth_accounts: {} }],
    }), 1_200)
    return true
  } catch {
    return false
  }
}

export function markWalletDisconnected() {
  try { localStorage.setItem(WALLET_DISCONNECTED_KEY, '1') } catch { /* private mode */ }
}

export function clearWalletDisconnectedMark() {
  try { localStorage.removeItem(WALLET_DISCONNECTED_KEY) } catch { /* private mode */ }
}

export function wasWalletExplicitlyDisconnected(): boolean {
  try { return localStorage.getItem(WALLET_DISCONNECTED_KEY) === '1' } catch { return false }
}

export function purgeWalletSessionStorage() {
  try { clearWalletStorage(localStorage) } catch { /* private mode */ }
  try { clearWalletStorage(sessionStorage) } catch { /* private mode */ }
  // WalletConnect v2 keeps sessions in IndexedDB on some browsers. Deleting
  // is best-effort and never blocks the local disconnect.
  try {
    for (const name of ['walletconnect', 'wc@2:client:0.3//session', 'wc@2:core:0.3//keychain']) {
      indexedDB.deleteDatabase(name)
    }
  } catch { /* unsupported */ }
  markWalletDisconnected()
}
