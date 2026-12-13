import { CalendarCheck, Flame, Gift } from 'lucide-react'
import { useDailyPack } from '@/hooks/useDailyPack'
import { isExpiredPending } from '@/lib/daily'
import { useGame } from '@/state/GameContext'
import { ErrorNote, Spinner } from './ui/bits'

/** Free daily soulbound pack (commit-reveal). Wallet mode only. */
export function DailyPackPanel() {
  const { mode, roster, navigate } = useGame()
  const daily = useDailyPack(async () => { await roster.refetch() })
  if (mode !== 'wallet' || !roster.claimed) return null

  const busy = daily.phase === 'switching' || daily.phase === 'wallet' || daily.phase === 'confirming'
  const s = daily.state
  const claimedToday = s && daily.today !== undefined && s.lastDay === daily.today && !s.pending
  const expiredPending = isExpiredPending(s, daily.today)
  const busyLabel = daily.phase === 'switching' ? 'SWITCHING NETWORK...'
    : daily.phase === 'wallet' ? 'CONFIRM IN WALLET...' : 'CONFIRMING...'

  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="daily-pack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="daily-pack" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-wide text-cream">
          <Gift className="text-gold-hi" /> Free daily pack
        </h2>
        {s && s.streak > 0n && (
          <span className="flex items-center gap-1 text-sm font-bold text-gold-hi">
            <Flame size={16} /> {s.streak.toString()}-day streak
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-parchment/75">
        Free soulbound card daily (UTC) · odds 60/28/10/2 · day-7 streak mints a Rare coach · gas only.
        Commit, then reveal on this device — unrevealed packs are forfeited, no re-roll.
      </p>
      {daily.error && <div className="mt-3"><ErrorNote>{daily.error}</ErrorNote></div>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {daily.readError && !s ? (
          <span className="flex flex-wrap items-center gap-3 text-sm text-ember">
            Could not read daily pack status (RPC issue).
            <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={() => void daily.refetch()}>RETRY</button>
          </span>
        ) : daily.loading || !s ? (
          <span className="flex items-center gap-2 text-sm text-parchment/70"><Spinner className="h-5 w-5" /> Reading daily pack status...</span>
        ) : claimedToday ? (
          <span className="flex items-center gap-2 text-sm font-bold text-moss">
            <CalendarCheck size={18} /> Claimed today. Come back tomorrow (UTC) to keep the streak.
          </span>
        ) : expiredPending || (!s.pending && s.canCommitToday) ? (
          <button type="button" disabled={busy} onClick={() => void daily.commit()} className="btn-gold flex min-h-[52px] items-center gap-2 rounded-xl px-8 text-base">
            {busy && <Spinner className="h-5 w-5" />}
            {busy ? busyLabel : 'COMMIT FREE DAILY PACK'}
          </button>
        ) : s.pending ? (
          daily.hasSecret ? (
            <button type="button" disabled={busy} onClick={() => void daily.reveal()} className="btn-gold flex min-h-[52px] items-center gap-2 rounded-xl px-8 text-base">
              {busy && <Spinner className="h-5 w-5" />}
              {busy ? busyLabel : 'REVEAL MY CARD'}
            </button>
          ) : (
            <span className="text-sm text-ember">A pack is committed but its secret is not on this device, so it cannot be revealed here. It expires on its own; commit again tomorrow.</span>
          )
        ) : (
          <span className="text-sm text-parchment/70">Daily pack unavailable right now.</span>
        )}
        {busy && (
          <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={daily.resetBusy}>
            STUCK? CHECK STATUS
          </button>
        )}
        <button type="button" className="btn-ghost min-h-[44px] rounded-lg px-4 text-xs" onClick={() => navigate('collection')}>
          VIEW COLLECTION
        </button>
      </div>
    </section>
  )
}
