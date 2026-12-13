import { Check, ExternalLink, HardDrive } from 'lucide-react'
import { CARDS_ADDRESS, CARDS_DEPLOY_TX, CHAIN_NAME, addressUrl, txUrl } from '@/lib/contract'

const ONCHAIN = [
  'Player Card and Coach Card ownership',
  'Unique card IDs',
  'Fixed starter pack, once per wallet (soulbound)',
  'Free daily soulbound pack, commit-reveal, fixed odds 60/28/10/2',
  'Unique team name + logo, premium Player/GK/Coach collectible NFT packs (tradable, not Arena-usable)',
  'Premium-only marketplace, 0% tavern fee',
  'Card rarity, fixed at mint',
  'Ghost-team snapshots + async battle results (contract recomputes the score; fake results revert)',
  'Soulbound battle points (win ⭐10, draw ⭐3, loss 0 — loser pays nothing) + onchain player levels',
]
const OFFCHAIN = [
  'Coach XP and leveling (saved in this browser; player levels are onchain)',
  'Team selection, formation and coach tactics (until saved as a ghost snapshot)',
  'English battle commentary playback (optional browser voice + synthesized crowd; result still contract-verified)',
  'Battle round playback (deterministic replay from the onchain seed)',
  'Commentary, stats and match record',
]

export function PrototypeStatus({ mode }: { mode: 'wallet' | 'demo' }) {
  const deployTx = CARDS_DEPLOY_TX
  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="proto-status">
      <h2 id="proto-status" className="font-display text-lg font-extrabold tracking-wide text-cream">Prototype status</h2>
      <p className="mt-1 text-sm text-parchment/70">What is real onchain, and what is still mocked. Test assets only.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="panel-inner p-4">
          <div className="mb-2 flex items-center gap-2 font-display text-xs font-extrabold tracking-widest text-moss">
            <Check size={14} /> ONCHAIN ({CHAIN_NAME.toUpperCase()})
          </div>
          <ul className="space-y-1.5 text-sm text-parchment/85">
            {ONCHAIN.map((t) => <li key={t}>{t}</li>)}
          </ul>
          {mode === 'demo' && <p className="mt-2 text-xs font-bold text-ember">Demo mode does not use the contract.</p>}
        </div>
        <div className="panel-inner p-4">
          <div className="mb-2 flex items-center gap-2 font-display text-xs font-extrabold tracking-widest text-ember">
            <HardDrive size={14} /> OFFCHAIN / MOCKED
          </div>
          <ul className="space-y-1.5 text-sm text-parchment/85">
            {OFFCHAIN.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {CARDS_ADDRESS ? (
          <a className="inline-flex min-h-[32px] items-center gap-1.5 text-gold-hi underline-offset-2 hover:underline" href={addressUrl(CARDS_ADDRESS)} target="_blank" rel="noopener noreferrer">
            Cards contract <span className="font-mono text-xs">{CARDS_ADDRESS.slice(0, 8)}...{CARDS_ADDRESS.slice(-6)}</span> <ExternalLink size={13} />
          </a>
        ) : (
          <span className="text-ember">Contract address is not configured (VITE_TAVERN_CARDS_ADDRESS).</span>
        )}
        {deployTx && (
          <a className="inline-flex min-h-[32px] items-center gap-1.5 text-gold-hi underline-offset-2 hover:underline" href={txUrl(deployTx)} target="_blank" rel="noopener noreferrer">
            Deployment transaction <ExternalLink size={13} />
          </a>
        )}
      </div>
      <p className="mt-3 text-xs text-parchment/55">Free cards are soulbound and are the only cards fielded in team/Arena; Premium NFT cards are optional collectible/tradable extras and the contract rejects them from ghost teams. Ghost battles are async PvC against frozen snapshots, not live PvP. Points cannot be transferred, sold or wagered; they only upgrade player levels.</p>
    </section>
  )
}
