import type { Hex } from 'viem'

/** A stored daily secret is only usable as a 32-byte hex value. */
export function isValidDailySecret(value: string | null | undefined): value is Hex {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value)
}

/**
 * Reuse an existing secret for today instead of minting a new one.
 * If an earlier commit transaction lands late (mobile wallet / WalletConnect
 * can hang the UI), overwriting the secret would make that pack unrevealable.
 */
export function pickDailySecret(existing: string | null | undefined, generate: () => Hex): Hex {
  return isValidDailySecret(existing) ? existing : generate()
}

/** Pending pack from an earlier day whose reveal window has passed. */
export function isExpiredPending(
  state: { pending: boolean; commitDay: bigint; canCommitToday: boolean } | undefined,
  today: bigint | undefined,
): boolean {
  return Boolean(state?.pending && today !== undefined && state.commitDay !== today && state.canCommitToday)
}
