import { Suspense, lazy, useEffect, useState } from 'react'
import { Wallet } from 'lucide-react'
import { useAccount } from 'wagmi'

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
  const { address, isConnected } = useAccount()
  const [load, setLoad] = useState(false)
  const [openSignal, setOpenSignal] = useState(0)
  useEffect(() => {
    const onOpen = () => { setLoad(true); setOpenSignal((n) => n + 1) }
    window.addEventListener(OPEN_WALLET_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_WALLET_EVENT, onOpen)
  }, [])
  if (!load) return (
    <button type="button" onClick={openWallet} className={isConnected ? 'btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs' : 'btn-gold flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs'}>
      <Wallet size={15} /><span className={isConnected ? 'font-mono text-[12px] font-semibold' : ''}>{isConnected && address ? `${address.slice(0, 6)}…${address.slice(-4)}` : 'Connect Wallet'}</span>
    </button>
  )
  return <Suspense fallback={null}><ConnectKitInner openSignal={openSignal} /></Suspense>
}
