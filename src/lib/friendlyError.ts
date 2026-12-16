/** Working Arc Testnet RPC. Some wallets ship rpc.testnet.arc.network, which is down. */
export const ARC_RPC_FIX_URL = 'https://rpc.testnet.arc.io'
export const ARC_FAUCET_URL = 'https://faucet.circle.com'

/** Flatten an error and its cause chain (viem/wallet errors nest the real reason). */
function errorText(err: unknown): string {
  const parts: string[] = []
  let cur: unknown = err
  for (let depth = 0; depth < 6 && cur != null; depth++) {
    if (cur instanceof Error) {
      parts.push(cur.message)
      const e = cur as Error & { shortMessage?: string; details?: string; code?: number | string; cause?: unknown }
      if (e.shortMessage) parts.push(e.shortMessage)
      if (e.details) parts.push(e.details)
      if (e.code != null) parts.push(String(e.code))
      cur = e.cause
    } else if (typeof cur === 'object') {
      const e = cur as { message?: string; shortMessage?: string; details?: string; code?: number | string; cause?: unknown }
      if (e.message) parts.push(e.message)
      if (e.shortMessage) parts.push(e.shortMessage)
      if (e.details) parts.push(e.details)
      if (e.code != null) parts.push(String(e.code))
      cur = e.cause
    } else {
      parts.push(String(cur))
      break
    }
  }
  return parts.join(' | ').toLowerCase()
}

/** Human-readable, specific text for wallet/RPC errors. */
export function friendlyError(err: unknown): string {
  const msg = errorText(err)
  if (msg.includes('user rejected') || msg.includes('user denied') || msg.includes('rejected the request') || msg.includes('4001')) return 'Transaction cancelled in your wallet.'
  if (msg.includes('starterpackalreadyclaimed') || msg.includes('already claimed')) return 'This wallet has already claimed its starter pack. Check your collection.'
  if (msg.includes('insufficient funds') || msg.includes('exceeds balance') || msg.includes('insufficient balance')) return `Not enough testnet USDC for gas. Get free testnet USDC from the Circle faucet (${ARC_FAUCET_URL}, pick Arc Testnet), then try again.`
  // Wallet-side RPC unreachable: e.g. Rabby/MetaMask configured with the dead
  // rpc.testnet.arc.network endpoint ("HTTP request failed / Failed to fetch").
  if (
    msg.includes('failed to fetch') || msg.includes('http request failed') ||
    msg.includes('rpc.testnet.arc.network') || msg.includes('empty reply') ||
    msg.includes('fetch failed') || msg.includes('networkerror') ||
    msg.includes('internal json-rpc error') || msg.includes('-32603')
  ) return `Your wallet could not reach the Arc Testnet RPC (rpc.testnet.arc.network is down). In your wallet, open Arc Testnet network settings and set the RPC URL to ${ARC_RPC_FIX_URL}, then try again. Nothing was claimed and no gas was spent.`
  if (msg.includes('chain') && msg.includes('switch')) return 'Could not switch to Arc Testnet (5042002). Switch networks in your wallet and try again.'
  if (msg.includes('revealtooearly')) return 'Too early to reveal — wait a few seconds, then reveal.'
  if (msg.includes('revealwindowexpired')) return 'Reveal window expired. That pack is forfeited; commit again today.'
  if (msg.includes('dailypackalreadycommittedtoday')) return 'A daily pack is already committed today. Check status, then reveal it.'
  if (msg.includes('nopendingdailypack')) return 'No committed daily pack found. Commit first, then reveal.'
  if (msg.includes('badsecret')) return 'Secret does not match this pack. Reveal on the device that committed.'
  if (msg.includes('starterpackrequired')) return 'Claim the starter pack first, then the daily pack unlocks.'
  if (msg.includes('timeout') || msg.includes('timed out')) return 'The Arc Testnet RPC timed out. Wait a few seconds and try again; nothing was claimed.'
  if (msg.includes('network') || msg.includes('fetch')) return `Network issue reaching Arc Testnet. Check your connection, or set your wallet's Arc Testnet RPC URL to ${ARC_RPC_FIX_URL}, then retry.`
  if (msg.includes('reverted')) return 'The transaction reverted onchain. Nothing was claimed.'
  return 'Something went wrong. Please try again.'
}
