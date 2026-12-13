import { motion } from 'framer-motion'
import { CardBack } from '@/components/cards/CardBack'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { getCoachTemplate } from '@/game/data/coaches'
import { getPlayerTemplate } from '@/game/data/players'
import type { OwnedCard } from '@/game/types'

/** Card-opening animation: every card starts face-down and flips in sequence. */
export function PackReveal({ cards }: { cards: OwnedCard[] }) {
  return (
    <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-6 sm:grid-cols-4" style={{ perspective: 1200 }}>
      {cards.map((c, i) => {
        const p = c.kind === 'player' ? getPlayerTemplate(c.templateId) : undefined
        const co = c.kind === 'coach' ? getCoachTemplate(c.templateId) : undefined
        return (
          <motion.div
            key={c.instanceId}
            className="preserve-3d relative aspect-[5/7] w-[138px]"
            initial={{ rotateY: 180, y: 30, opacity: 0 }}
            animate={{ rotateY: 0, y: 0, opacity: 1 }}
            transition={{ delay: 0.25 + i * 0.4, duration: 0.8, type: 'spring', stiffness: 110, damping: 15 }}
          >
            <div className="backface-hidden absolute inset-0">
              {p && <PlayerCard template={p} rarity={c.rarity} size="sm" />}
              {co && <CoachCard template={co} rarity={c.rarity} size="sm" />}
            </div>
            <div className="backface-hidden absolute inset-0" style={{ transform: 'rotateY(180deg)' }}>
              <CardBack size="sm" />
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}
