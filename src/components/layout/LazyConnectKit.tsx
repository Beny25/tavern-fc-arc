import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Check, Copy, LogOut, RefreshCw, Wallet } from 'lucide-react'
import { useAccount, useBalance, useConfig, useConnections, useDisconnect } from 'wagmi'
import { ARC_CHAIN_ID } from '@/lib/contract'
import {
  clearWalletDisconnectedMark,
  markWalletDisconnected,
  purgeWalletSessionStorage,
  revokeWalletPermission,
  withTimeout,
} from '@/lib/walletDisconnect'

export const OPEN_WALLET_EVENT = 'tavern:open-wallet'
export const openWallet = () => window.dispatchEvent(new Event(OPEN_WALLET_EVENT))

const ConnectKitInner = lazy(async () => {
  const { ConnectKitButton, ConnectKitProvider, useModal } = await import('connectkit')
  function Inner({ openSignal }: { openSignal: number }) {
    const { setOpen } = useModal()
    useEffect(() => { if (openSignal > 0) setOpen(true) }, [openSignal, setOpen])
    return (
      <ConnectKitButton.Custom>
        {({ isConnected, show, truncatedAddress, isConnecting }) => (
          <button type="button" onClick={show} className={isConnected ? 'btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs' : 'btn-gold flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs'}>
            <Wallet size={15} />
            <span className={isConnected ? 'font-mono text-[12px] font-semibold' : ''}>{isConnected ? truncatedAddress : isConnecting ? 'Connecting...' : 'Connect Wallet'}</span>
          </button>
        )}
      </ConnectKitButton.Custom>
    )
  }
  return { default: ({ openSignal }: { openSignal: number }) => <ConnectKitProvider><Inner openSignal={openSignal} /></ConnectKitProvider> }
})

export function LazyConnectKit() {
  const { address, connector, isConnected } = useAccount()
  const connections = useConnections()
  const { disconnectAsync } = useDisconnect()
  const config = useConfig()
  const balance = useBalance({ address, chainId: ARC_CHAIN_ID, query: { enabled: Boolean(address) } })
  const [load, setLoad] = useState(false)
  const [openSignal, setOpenSignal] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onOpen = () => {
      // Opening the picker is an explicit user action, so a future successful
      // connection may reconnect normally again.
      clearWalletDisconnectedMark()
      setLoad(true)
      setOpenSignal((n) => n + 1)
    }
    window.addEventListener(OPEN_WALLET_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_WALLET_EVENT, onOpen)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [menuOpen])

  async function forceDisconnect(openPickerAfter = false) {
    if (busy) return
    setBusy(true)
    markWalletDisconnected()
    try {
      const active = connections.length ? connections : connector ? [{ connector }] : []
      // Best-effort permission revoke (MetaMask/injected). A slow or silent
      // wallet must never trap the user in the connected state.
      await Promise.all(active.map(async ({ connector: item }) => {
        try {
          const provider = await withTimeout(Promise.resolve(item.getProvider()), 800)
          await revokeWalletPermission(provider)
        } catch { /* local disconnect continues */ }
      }))
      await Promise.all(active.map(async ({ connector: item }) => {
        try { await withTimeout(disconnectAsync({ connector: item }), 2_500) } catch { /* force below */ }
      }))
    } finally {
      // Force the local wagmi state even if MetaMask/WalletConnect never
      // answers, then remove every persisted session that could resurrect it.
      config.setState((state) => ({ ...state, connections: new Map(), current: null, status: 'disconnected' }))
      purgeWalletSessionStorage()
      setMenuOpen(false)
      setBusy(false)
      if (openPickerAfter) window.setTimeout(openWallet, 50)
    }
  }

  if (isConnected && address) {
    return (
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs"
        >
          <Wallet size={15} />
          <span className="font-mono text-[12px] font-semibold">{`${address.slice(0, 6)}…${address.slice(-4)}`}</span>
          <span aria-hidden="true">▾</span>
        </button>
        {menuOpen && (
          <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-gold/25 bg-[#171208] p-3 shadow-2xl">
            <p className="break-all font-mono text-[11px] leading-relaxed text-cream/90">{address}</p>
            <p className="mt-1 text-xs text-cream/65">
              {balance.data ? `${Number(balance.data.formatted).toLocaleString(undefined, { maximumFractionDigits: 4 })} test USDC · Arc Testnet` : 'Arc Testnet'}
            </p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                className="btn-ghost flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-xs"
                onClick={() => {
                  void navigator.clipboard?.writeText(address).then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1_500)
                  }).catch(() => undefined)
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy address'}
              </button>
              <button
                type="button"
                disabled={busy}
                className="btn-ghost flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-xs disabled:opacity-60"
                onClick={() => void forceDisconnect(true)}
              >
                <RefreshCw size={15} /> {busy ? 'Disconnecting…' : 'Switch wallet'}
              </button>
              <button
                type="button"
                disabled={busy}
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300/25 bg-red-950/40 px-3 text-left text-xs font-semibold text-red-100 disabled:opacity-60"
                onClick={() => void forceDisconnect(false)}
              >
                <LogOut size={15} /> {busy ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  if (!load) return (
    <button type="button" onClick={openWallet} className="btn-gold flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs">
      <Wallet size={15} /><span>Connect Wallet</span>
    </button>
  )
  return <Suspense fallback={null}><ConnectKitInner openSignal={openSignal} /></Suspense>
}
