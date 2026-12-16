import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, Copy, LogOut, QrCode, RefreshCw, RotateCcw, Wallet, X } from 'lucide-react'
import { useAccount, useBalance, useConfig, useConnect, useConnections, useDisconnect, useReadContract, useSwitchChain } from 'wagmi'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { TeamLogo } from '@/components/TeamLogo'
import {
  clearWalletDisconnectedMark,
  isSuccessfulWalletConnection,
  isWalletConnectionStale,
  markWalletDisconnected,
  purgeWalletSessionStorage,
  revokeWalletPermission,
  withTimeout,
} from '@/lib/walletDisconnect'

export const OPEN_WALLET_EVENT = 'tavern:open-wallet'
export const openWallet = () => window.dispatchEvent(new Event(OPEN_WALLET_EVENT))

type Eip1193Window = Window & { ethereum?: unknown }

function hasInjectedProvider() {
  return typeof window !== 'undefined' && Boolean((window as Eip1193Window).ethereum)
}

function connectorLabel(connector: { id: string; name: string; type: string }) {
  if (connector.type === 'walletConnect' || connector.id === 'walletConnect') return 'WalletConnect (QR / mobile app)'
  if (connector.id === 'injected' || connector.name === 'Injected') return 'Browser Wallet (Injected)'
  return connector.name
}

function friendlyConnectError(error: unknown, injected: boolean) {
  const message = error instanceof Error ? error.message : String(error)
  if (/provider.*not found|connector.*not found|no provider|not installed/i.test(message)) {
    return injected
      ? 'No browser wallet extension was detected. Install/unlock MetaMask, OKX Wallet or Rabby, refresh this page, or use WalletConnect below.'
      : 'WalletConnect could not start. Check your connection and try again, or use a browser wallet extension.'
  }
  if (/user rejected|user denied|rejected the request/i.test(message)) return 'Connection cancelled in your wallet.'
  if (/chain|network/i.test(message)) return 'Could not switch to Arc Testnet (5042002). Switch networks in your wallet and try again.'
  return message.slice(0, 220) || 'Could not connect. Try again.'
}

export function LazyConnectKit() {
  const { address, chainId, connector, isConnected, status } = useAccount()
  const { switchChainAsync, isPending: switchingChain } = useSwitchChain()
  const connections = useConnections()
  const { disconnectAsync } = useDisconnect()
  const config = useConfig()
  const balance = useBalance({ address, chainId: ARC_CHAIN_ID, query: { enabled: Boolean(address) } })
  const teamQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'teamOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: Boolean(address && CARDS_ADDRESS) } })
  const pointsQ = useReadContract({ address: CARDS_ADDRESS, abi: cardsAbi, functionName: 'pointsOf', args: address ? [address] : undefined, chainId: ARC_CHAIN_ID, query: { enabled: Boolean(address && CARDS_ADDRESS), refetchInterval: 20_000 } })
  const team = teamQ.data?.[2] ? { name: teamQ.data[0], logoId: teamQ.data[1] } : undefined
  const { connectAsync, connectors, isPending: connecting } = useConnect()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerError, setPickerError] = useState('')
  const [pendingConnector, setPendingConnector] = useState('')
  const [injectedDetected, setInjectedDetected] = useState(hasInjectedProvider)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [connectingSince, setConnectingSince] = useState<number>()
  const [now, setNow] = useState(Date.now())
  const statusRef = useRef(status)
  const connectingSinceRef = useRef<number>()
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => { statusRef.current = status }, [status])

  // Only a verified account on Arc Testnet clears the explicit-disconnect
  // mark. Opening/cancelling the picker or landing on the wrong chain must
  // not let a stale persisted session auto-reconnect on the next refresh.
  useEffect(() => {
    if (isSuccessfulWalletConnection(address, chainId, ARC_CHAIN_ID)) clearWalletDisconnectedMark()
  }, [address, chainId])

  useEffect(() => {
    if (status === 'connecting' || status === 'reconnecting') {
      if (!connectingSinceRef.current) {
        connectingSinceRef.current = Date.now()
        setConnectingSince(connectingSinceRef.current)
      }
      const timer = window.setInterval(() => setNow(Date.now()), 1_000)
      return () => window.clearInterval(timer)
    }
    connectingSinceRef.current = undefined
    setConnectingSince(undefined)
  }, [status])

  useEffect(() => {
    const onOpen = () => {
      // Do not clear the disconnect mark here: the picker may be cancelled,
      // fail, or connect on the wrong chain. It clears on verified success.
      // Also avoid stacking a picker on top of a live reconnect attempt.
      if ((statusRef.current === 'connecting' || statusRef.current === 'reconnecting')
        && !isWalletConnectionStale(statusRef.current, connectingSinceRef.current, Date.now())) return
      setPickerError('')
      setInjectedDetected(hasInjectedProvider())
      setPickerOpen(true)
    }
    window.addEventListener(OPEN_WALLET_EVENT, onOpen)
    const onAnnounce = () => setInjectedDetected(true)
    window.addEventListener('eip6963:announceProvider', onAnnounce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    return () => {
      window.removeEventListener(OPEN_WALLET_EVENT, onOpen)
      window.removeEventListener('eip6963:announceProvider', onAnnounce)
    }
  }, [])

  useEffect(() => {
    if (!pickerOpen) return
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setPickerOpen(false) }
    document.addEventListener('keydown', escape)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', escape)
      document.body.style.overflow = previousOverflow
    }
  }, [pickerOpen])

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
      // wagmi persistence can rewrite its key asynchronously after setState;
      // purge once more so the stale session cannot resurrect on refresh.
      window.setTimeout(purgeWalletSessionStorage, 350)
      setPickerOpen(false)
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
          {team ? <TeamLogo logoId={team.logoId} size={22} /> : <Wallet size={15} />}
          <span className={team ? 'max-w-[110px] truncate font-display text-[12px] font-extrabold text-gold-hi sm:max-w-[150px]' : 'font-mono text-[12px] font-semibold'}>
            {team ? team.name : `${address.slice(0, 6)}…${address.slice(-4)}`}
          </span>
          <span aria-hidden="true">▾</span>
        </button>
        {menuOpen && (
          <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-gold/25 bg-[#171208] p-3 shadow-2xl">
            {team && <p className="font-display text-sm font-extrabold text-gold-hi">{team.name}</p>}
            <div className="mt-1 flex items-start gap-1.5">
              <p className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-cream/90">{address}</p>
              <button
                type="button"
                aria-label="Copy address"
                title="Copy address"
                className="shrink-0 rounded-md p-1.5 text-cream/70 hover:bg-white/10 hover:text-cream"
                onClick={() => {
                  void navigator.clipboard?.writeText(address).then(() => {
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1_500)
                  }).catch(() => undefined)
                }}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
            <p className="mt-1 text-xs text-cream/65">
              {balance.data ? `${Number(balance.data.formatted).toLocaleString(undefined, { maximumFractionDigits: 4 })} test USDC · Arc Testnet` : 'Arc Testnet'}
            </p>
            <p className="mt-1 text-xs font-semibold text-gold-hi">
              ⭐ {(pointsQ.data ?? 0n).toString()} soulbound points
            </p>
            {chainId !== ARC_CHAIN_ID && (
              <p className="mt-2 flex gap-1.5 text-xs leading-relaxed text-amber-200">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                Wrong network. Switch to Arc Testnet (5042002) to finish connecting.
              </p>
            )}
            <div className="mt-3 grid gap-2">
              {chainId !== ARC_CHAIN_ID && (
                <button
                  type="button"
                  disabled={busy || switchingChain}
                  className="btn-gold flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-xs disabled:opacity-60"
                  onClick={() => void switchChainAsync({ chainId: ARC_CHAIN_ID }).catch(() => undefined)}
                >
                  <RefreshCw size={15} /> {switchingChain ? 'Switching…' : 'Switch to Arc Testnet'}
                </button>
              )}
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

  if (status === 'connecting' || status === 'reconnecting') {
    const stale = isWalletConnectionStale(status, connectingSince, now)
    return (
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={!stale} onClick={() => void forceDisconnect(true)} className="btn-gold flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs disabled:opacity-70">
          {stale ? <RotateCcw size={15} /> : <RefreshCw size={15} className="animate-spin" />}
          <span>{stale ? 'Reset connection' : status === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}</span>
        </button>
        {stale && (
          <button type="button" disabled={busy} onClick={() => void forceDisconnect(false)} className="btn-ghost flex min-h-[44px] items-center rounded-lg px-2.5 text-xs disabled:opacity-60">
            Reset
          </button>
        )}
      </div>
    )
  }

  async function connectWith(connector: (typeof connectors)[number]) {
    const injected = connector.type !== 'walletConnect' && connector.id !== 'walletConnect'
    setPickerError('')
    setPendingConnector(connector.uid)
    try {
      await connectAsync({ connector, chainId: ARC_CHAIN_ID })
      setPickerOpen(false)
    } catch (error) {
      setPickerError(friendlyConnectError(error, injected))
    } finally {
      setPendingConnector('')
    }
  }

  const orderedConnectors = [...connectors].sort((a, b) => {
    const rank = (c: typeof a) => (c.id === 'injected' ? 0 : c.type === 'walletConnect' || c.id === 'walletConnect' ? 2 : 1)
    return rank(a) - rank(b)
  })
  const hasInjectedConnector = orderedConnectors.some((c) => c.type !== 'walletConnect' && c.id !== 'walletConnect')

  return (
    <>
      <button type="button" onClick={openWallet} className="btn-gold flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs">
        <Wallet size={15} /><span>Connect Wallet</span>
      </button>
      {/* Portal to <body>: the sticky header uses backdrop-blur, which makes
          it the containing block for fixed descendants — without the portal
          this "fixed inset-0" overlay is trapped in the header box and the
          modal clips off the top of the screen. */}
      {pickerOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 sm:p-4" role="dialog" aria-modal="true" aria-label="Connect wallet" onClick={() => setPickerOpen(false)}>
          <div className="my-auto flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-gold/30 bg-[#171208] p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex shrink-0 items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold text-gold-hi">Connect Wallet</h2>
                <p className="mt-1 text-sm leading-relaxed text-cream/75">Arc Testnet only (chain 5042002). Pick your browser wallet extension, or WalletConnect for a mobile app.</p>
              </div>
              <button type="button" aria-label="Close wallet picker" className="rounded-lg p-2 text-cream/70 hover:bg-white/10 hover:text-cream" onClick={() => setPickerOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 grid min-h-0 flex-1 gap-2 overflow-y-auto overscroll-contain pr-1">
              {orderedConnectors.map((connector) => {
                const isWalletConnect = connector.type === 'walletConnect' || connector.id === 'walletConnect'
                const pending = connecting && pendingConnector === connector.uid
                return (
                  <button
                    key={connector.uid}
                    type="button"
                    disabled={connecting}
                    onClick={() => void connectWith(connector)}
                    className="flex min-h-[56px] items-center gap-3 rounded-xl border border-gold/25 bg-white/5 px-4 text-left hover:bg-white/10 disabled:opacity-60"
                  >
                    {isWalletConnect ? <QrCode size={20} className="shrink-0 text-gold-hi" /> : <Wallet size={20} className="shrink-0 text-gold-hi" />}
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-cream">{pending ? 'Connecting…' : connectorLabel(connector)}</span>
                      <span className="block text-xs leading-relaxed text-cream/65">
                        {isWalletConnect
                          ? 'Scan a QR code with MetaMask, OKX or another mobile wallet.'
                          : injectedDetected
                            ? 'Extension detected in this browser — approve the connection in your wallet.'
                            : 'MetaMask, OKX Wallet, Rabby or another EVM extension in this browser.'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            {!injectedDetected && (
              <p className="mt-3 flex shrink-0 gap-2 rounded-lg border border-amber-300/25 bg-amber-950/40 p-3 text-xs leading-relaxed text-amber-100">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                No browser wallet extension detected yet. If you just installed or unlocked one, refresh this page — or use WalletConnect above.
              </p>
            )}
            {!hasInjectedConnector && (
              <p role="alert" className="mt-3 shrink-0 text-xs leading-relaxed text-ember">Browser-wallet connector is unavailable in this build. Use WalletConnect, or refresh and try again.</p>
            )}
            {pickerError && <p role="alert" className="mt-3 shrink-0 rounded-lg border border-red-300/25 bg-red-950/40 p-3 text-xs leading-relaxed text-red-100">{pickerError}</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
