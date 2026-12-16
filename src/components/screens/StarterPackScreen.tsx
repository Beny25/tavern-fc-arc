import { openWallet } from '@/components/layout/LazyConnectKit'
import { motion } from 'framer-motion'
import { CheckCircle2, ExternalLink, Gift, Lock } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useAccount } from 'wagmi'
import { CardBack } from '@/components/cards/CardBack'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { PackReveal } from '@/components/PackReveal'
import { ErrorNote, SectionTitle, Spinner } from '@/components/ui/bits'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import { useStarterClaim, type ClaimPhase } from '@/hooks/useStarterClaim'
import { CARDS_ADDRESS, CHAIN_NAME, txUrl } from '@/lib/contract'
import { useGame } from '@/state/GameContext'

const PHASE_TEXT: Record<ClaimPhase, string> = {
  idle: 'Claim starter pack',
  switching: `Switching to ${CHAIN_NAME}...`,
  wallet: 'Confirm in your wallet...',
  confirming: `Confirming on ${CHAIN_NAME}...`,
  success: 'Claimed',
  error: 'Try again',
}

export function StarterPackScreen() {
  const { mode, roster, navigate, claimDemoStarter } = useGame()
  const { isConnected } = useAccount()
  const [justOpened, setJustOpened] = useState(false)
  const [demoOpening, setDemoOpening] = useState(false)
  const [opening, setOpening] = useState(false)

  const onConfirmed = useCallback(async () => {
    setOpening(true)
    for (let i = 0; i < 5; i++) {
      if (await roster.refetch()) break
      await new Promise((r) => setTimeout(r, 1000))
    }
    setJustOpened(true)
  }, [roster])
  const { claim, phase, error, hash, reset } = useStarterClaim(onConfirmed)

  const busy = phase === 'switching' || phase === 'wallet' || phase === 'confirming'
  const alreadyClaimed = roster.claimed && !opening && !justOpened && !demoOpening
  const showReveal = (justOpened || demoOpening) && roster.cards.length > 0

  const demoClaim = () => {
    setDemoOpening(true)
    claimDemoStarter()
  }

  if (mode === 'wallet' && !isConnected) {
    return (
      <div>
        <SectionTitle sub="Connect a wallet on Arc Testnet to claim your fixed starter pack.">Starter Pack</SectionTitle>
        <div className="panel mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
          <Lock className="text-gold-hi" size={30} />
          <p className="text-parchment/80">The starter pack is minted to your wallet as test cards on {CHAIN_NAME}. Connect a wallet to continue.</p>
          <button type="button" className="btn-gold min-h-[48px] rounded-lg px-8" onClick={() => openWallet()}>CONNECT WALLET</button>
        </div>
      </div>
    )
  }

  if (mode === 'wallet' && !CARDS_ADDRESS) {
    return <ErrorNote>The cards contract address is not configured, so the starter pack cannot be claimed.</ErrorNote>
  }

  if (mode === 'wallet' && (roster.status === 'loading' || roster.status === 'idle')) {
    return <div className="flex items-center justify-center gap-3 py-24 text-parchment/70"><Spinner className="h-6 w-6" /> Checking your wallet on {CHAIN_NAME}...</div>
  }

  if (mode === 'wallet' && roster.status === 'error') {
    return (
      <div className="mx-auto max-w-lg space-y-3">
        <ErrorNote>Could not read your starter pack status from {CHAIN_NAME}. {roster.error ? 'The RPC did not respond.' : ''}</ErrorNote>
        <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-5 text-sm" onClick={() => void roster.refetch()}>Retry</button>
      </div>
    )
  }

  return (
    <div>
      <SectionTitle sub="Every new player gets the same fixed pack: 6 Common players and 2 coaches. No randomness, no payment.">
        Starter Pack
      </SectionTitle>

      {showReveal ? (
        <div className="space-y-8">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-gold-hi"><CheckCircle2 /> Starter pack opened</div>
          <PackReveal cards={roster.cards} />
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-sm text-parchment/80">
              {mode === 'wallet'
                ? <>These are test cards owned by your wallet on {CHAIN_NAME}.{hash && <> <a className="inline-flex items-center gap-1 text-gold-hi hover:underline" href={txUrl(hash)} target="_blank" rel="noopener noreferrer">View transaction <ExternalLink size={13} /></a></>}</>
                : 'Demo cards live only on this device. They are not onchain.'}
            </div>
            <button type="button" className="btn-gold min-h-[48px] rounded-lg px-6" onClick={() => navigate('team')}>BUILD YOUR TEAM</button>
          </div>
        </div>
      ) : alreadyClaimed ? (
        <div className="space-y-6">
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2 text-parchment/90"><CheckCircle2 className="text-moss" /> Starter pack already claimed{mode === 'wallet' ? ' by this wallet. It can only be claimed once.' : '.'}</div>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={() => navigate('collection')}>VIEW COLLECTION</button>
              <button type="button" className="btn-gold min-h-[44px] rounded-lg px-5 text-xs" onClick={() => navigate('team')}>BUILD YOUR TEAM</button>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {roster.cards.map((c) => {
              const p = c.kind === 'player' ? getPlayerTemplate(c.templateId) : undefined
              const co = c.kind === 'coach' ? getCoachTemplate(c.templateId) : undefined
              return p ? <PlayerCard key={c.instanceId} template={p} rarity={c.rarity} size="sm" /> : co ? <CoachCard key={c.instanceId} template={co} rarity={c.rarity} size="sm" /> : null
            })}
          </div>
        </div>
      ) : (
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div className="relative mx-auto flex h-[300px] w-full max-w-[420px] items-center justify-center" aria-hidden>
            {[-18, -9, 0, 9, 18].map((r, i) => (
              <motion.div
                key={r}
                className={busy ? 'absolute animate-wobble' : 'absolute'}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0, rotate: r }}
                transition={{ delay: i * 0.07, type: 'spring', stiffness: 180, damping: 18 }}
                style={{ transformOrigin: '50% 100%', zIndex: i }}
              >
                <CardBack size="md" />
              </motion.div>
            ))}
          </div>
          <div className="panel space-y-4 p-6">
            <div className="flex items-center gap-2 font-display text-lg font-extrabold text-cream"><Gift className="text-gold-hi" /> What is inside</div>
            <ul className="space-y-1.5 text-parchment/85">
              <li>6 Common Player Cards: Old Shellby (GK), Grub Stonebrow (DF), Hobnail Hogg + Marigold Quill (MF), Pip Rustpaw + Bramble Bolt (FW)</li>
              <li>2 Common Coach Cards: Fox Tactician and Iron Bear</li>
              <li className="text-sm text-parchment/60">Identical for every player. Rarity is fixed forever when the cards are minted.</li>
            </ul>
            {mode === 'wallet' ? (
              <p className="text-sm text-parchment/70">Claiming sends one transaction on {CHAIN_NAME} and uses a little testnet USDC for gas. You confirm it in your wallet. No real funds.</p>
            ) : (
              <p className="text-sm font-bold text-ember">Demo mode: these cards are saved on this device only and are not onchain.</p>
            )}
            {error && (
              <ErrorNote>
                {error}
                {error.includes('faucet') && (
                  <> <a className="font-bold underline" href="https://faucet.circle.com" target="_blank" rel="noopener noreferrer">Open Circle faucet</a></>
                )}
                {error.includes('rpc.testnet.arc.io') && (
                  <> <button type="button" className="font-bold underline" onClick={() => void navigator.clipboard?.writeText('https://rpc.testnet.arc.io')}>Copy working RPC URL</button></>
                )}
              </ErrorNote>
            )}
            {hash && phase === 'confirming' && (
              <a className="inline-flex items-center gap-1 text-sm text-gold-hi hover:underline" href={txUrl(hash)} target="_blank" rel="noopener noreferrer">
                Transaction submitted <ExternalLink size={13} />
              </a>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={mode === 'demo' ? demoClaim : phase === 'error' ? () => { reset(); void claim() } : () => void claim()}
              className="btn-gold flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl text-lg"
            >
              {busy && <Spinner className="h-5 w-5" />}
              {mode === 'demo' ? 'OPEN DEMO PACK' : PHASE_TEXT[phase].toUpperCase()}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
