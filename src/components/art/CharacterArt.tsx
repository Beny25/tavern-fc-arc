/**
 * Original cartoon bandit-footballer portraits, generated as SVG from an ArtSpec.
 * No external images, no real people, no club marks.
 */
import { memo, type ReactNode } from 'react'
import type { ArtSpec } from '@/game/types'

const INK = '#1a110a'
const S = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

function Ears({ sp, f, b }: { sp: ArtSpec['species']; f: string; b: string }): ReactNode {
  const dark = 'rgba(0,0,0,0.28)'
  switch (sp) {
    case 'hare':
      return (<>
        <g transform="rotate(-10 78 60)"><ellipse cx="78" cy="38" rx="11" ry="34" fill={f} {...S} /><ellipse cx="78" cy="40" rx="5" ry="24" fill="#e8a9a0" /></g>
        <g transform="rotate(10 122 60)"><ellipse cx="122" cy="38" rx="11" ry="34" fill={f} {...S} /><ellipse cx="122" cy="40" rx="5" ry="24" fill="#e8a9a0" /></g>
      </>)
    case 'mouse':
      return (<><circle cx="58" cy="64" r="22" fill={f} {...S} /><circle cx="58" cy="64" r="13" fill="#e8a9a0" /><circle cx="142" cy="64" r="22" fill={f} {...S} /><circle cx="142" cy="64" r="13" fill="#e8a9a0" /></>)
    case 'cat': case 'fox': case 'wolf':
      return (<>
        <path d="M54 80 L58 30 L94 58 Z" fill={f} {...S} /><path d="M62 70 L64 42 L84 58 Z" fill={sp === 'fox' ? '#2b1c12' : '#e8a9a0'} />
        <path d="M146 80 L142 30 L106 58 Z" fill={f} {...S} /><path d="M138 70 L136 42 L116 58 Z" fill={sp === 'fox' ? '#2b1c12' : '#e8a9a0'} />
      </>)
    case 'bat':
      return (<>
        <path d="M52 84 L36 6 L92 56 Z" fill={f} {...S} /><path d="M58 70 L46 24 L82 56 Z" fill={b} opacity="0.7" />
        <path d="M148 84 L164 6 L108 56 Z" fill={f} {...S} /><path d="M142 70 L154 24 L118 56 Z" fill={b} opacity="0.7" />
      </>)
    case 'owl':
      return (<><path d="M54 78 L50 34 L88 54 Z" fill={f} {...S} /><path d="M146 78 L150 34 L112 54 Z" fill={f} {...S} /></>)
    case 'boar': case 'badger':
      return (<><ellipse cx="56" cy="68" rx="14" ry="16" fill={f} {...S} /><ellipse cx="144" cy="68" rx="14" ry="16" fill={f} {...S} /><ellipse cx="56" cy="70" rx="6" ry="8" fill={dark} /><ellipse cx="144" cy="70" rx="6" ry="8" fill={dark} /></>)
    case 'drake':
      return (<><path d="M60 70 L40 44 L82 56 Z" fill={b} {...S} /><path d="M140 70 L160 44 L118 56 Z" fill={b} {...S} /></>)
    case 'magpie': case 'tortoise': case 'ram': case 'lion':
      return sp === 'lion' ? <><circle cx="58" cy="66" r="14" fill={f} {...S} /><circle cx="142" cy="66" r="14" fill={f} {...S} /></> : null
    default: // raccoon, bear
      return (<><circle cx="60" cy="64" r="17" fill={f} {...S} /><circle cx="60" cy="64" r="8" fill={sp === 'raccoon' ? '#2b2623' : dark} /><circle cx="140" cy="64" r="17" fill={f} {...S} /><circle cx="140" cy="64" r="8" fill={sp === 'raccoon' ? '#2b2623' : dark} /></>)
  }
}

function Behind({ sp, f, b, trim }: { sp: ArtSpec['species']; f: string; b: string; trim: string }): ReactNode {
  if (sp === 'lion') {
    const pts = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2
      return `${100 + Math.cos(a) * 64},${100 + Math.sin(a) * 60}`
    }).join(' ')
    return <polygon points={pts} fill="#8c5a20" {...S} />
  }
  if (sp === 'tortoise') return <ellipse cx="100" cy="150" rx="82" ry="62" fill="#5b7a3f" {...S} />
  if (sp === 'bat') return (<>
    <path d="M30 206 Q8 140 24 112 Q46 150 62 156 Z" fill={b} {...S} /><path d="M170 206 Q192 140 176 112 Q154 150 138 156 Z" fill={b} {...S} />
  </>)
  if (sp === 'ram') return null
  void f; void trim
  return null
}

function Horns({ sp, accessory, trim }: { sp: ArtSpec['species']; accessory: ArtSpec['accessory']; trim: string }): ReactNode {
  if (sp === 'ram') return (<>
    <path d="M62 66 C20 40 14 108 54 100 C36 96 40 66 62 70" fill="#d8c79c" {...S} />
    <path d="M138 66 C180 40 186 108 146 100 C164 96 160 66 138 70" fill="#d8c79c" {...S} />
    <path d="M78 52 Q100 36 122 52 Q112 66 100 62 Q88 66 78 52Z" fill="#f1e8d3" {...S} />
  </>)
  if (sp === 'drake') return (<>
    <path d="M70 58 L58 18 L88 50 Z" fill="#f0d078" {...S} /><path d="M130 58 L142 18 L112 50 Z" fill="#f0d078" {...S} />
    <path d="M92 52 L100 30 L108 52 Z" fill="#f0d078" {...S} />
  </>)
  if (accessory === 'horns') return (<>
    <path d="M66 62 L48 24 L86 52 Z" fill={trim} {...S} /><path d="M134 62 L152 24 L114 52 Z" fill={trim} {...S} />
  </>)
  return null
}

function Muzzle({ sp, f, b }: { sp: ArtSpec['species']; f: string; b: string }): ReactNode {
  switch (sp) {
    case 'magpie':
      return <path d="M86 98 L114 98 L100 128 Z" fill="#e8943a" {...S} />
    case 'owl':
      return (<><ellipse cx="78" cy="94" rx="24" ry="24" fill={b} {...S} /><ellipse cx="122" cy="94" rx="24" ry="24" fill={b} {...S} /><path d="M90 104 L110 104 L100 126 Z" fill="#e8b23a" {...S} /></>)
    case 'drake':
      return (<><ellipse cx="100" cy="116" rx="30" ry="20" fill={f} {...S} /><circle cx="90" cy="112" r="3" fill={INK} /><circle cx="110" cy="112" r="3" fill={INK} /></>)
    case 'tortoise':
      return <path d="M82 112 Q100 100 118 112 Q112 126 100 126 Q88 126 82 112Z" fill="#c9bd7b" {...S} />
    case 'boar':
      return (<><ellipse cx="100" cy="116" rx="26" ry="18" fill="#e3a79b" {...S} /><circle cx="92" cy="116" r="4" fill={INK} /><circle cx="108" cy="116" r="4" fill={INK} /><path d="M78 124 L70 140 L86 128Z" fill="#f4ecd8" {...S} /><path d="M122 124 L130 140 L114 128Z" fill="#f4ecd8" {...S} /></>)
    case 'wolf': case 'fox':
      return (<><path d="M72 108 Q100 84 128 108 Q116 138 100 142 Q84 138 72 108Z" fill={b} {...S} /><ellipse cx="100" cy="114" rx="8" ry="6" fill={INK} /></>)
    case 'badger':
      return (<><ellipse cx="100" cy="116" rx="22" ry="17" fill={b} {...S} /><ellipse cx="100" cy="110" rx="8" ry="6" fill={INK} /></>)
    case 'bat': case 'cat': case 'hare': case 'mouse': case 'raccoon':
      return (<><ellipse cx="100" cy="116" rx="22" ry="16" fill={b} {...S} /><path d="M93 108 L107 108 L100 117 Z" fill={sp === 'cat' || sp === 'hare' || sp === 'mouse' ? '#d98a8a' : INK} {...S} /></>)
    default:
      return (<><ellipse cx="100" cy="116" rx="24" ry="18" fill={b} {...S} /><ellipse cx="100" cy="108" rx="8" ry="6" fill={INK} /></>)
  }
}

function Face({ art }: { art: ArtSpec }): ReactNode {
  const e = art.expression
  const owl = art.species === 'owl'
  const lid = e === 'sly' || e === 'smirk'
  const eyeFill = owl ? '#f5d15a' : '#fbf6e8'
  const brow = e === 'grumpy' || e === 'roar'
    ? (<><path d="M64 70 L90 82" stroke={INK} strokeWidth="5" strokeLinecap="round" /><path d="M136 70 L110 82" stroke={INK} strokeWidth="5" strokeLinecap="round" /></>)
    : e === 'cheer'
      ? (<><path d="M64 74 Q76 62 90 74" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M136 74 Q124 62 110 74" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" /></>)
      : (<><path d="M66 74 L90 72" stroke={INK} strokeWidth="4" strokeLinecap="round" /><path d="M134 72 L110 74" stroke={INK} strokeWidth="4" strokeLinecap="round" /></>)
  const mouthY = art.species === 'drake' ? 124 : art.species === 'boar' ? 128 : 126
  const mouth =
    e === 'grin' || e === 'cheer'
      ? <path d={`M82 ${mouthY - 2} Q100 ${mouthY + 16} 118 ${mouthY - 2} Z`} fill="#6b1d1d" {...S} />
      : e === 'roar'
        ? (<><path d={`M80 ${mouthY - 2} Q100 ${mouthY + 22} 120 ${mouthY - 2} Z`} fill="#5a1414" {...S} /><path d={`M86 ${mouthY} L90 ${mouthY + 7} L94 ${mouthY}Z M106 ${mouthY} L110 ${mouthY + 7} L114 ${mouthY}Z`} fill="#fff" /></>)
        : e === 'grumpy'
          ? <path d={`M84 ${mouthY + 4} Q100 ${mouthY - 4} 116 ${mouthY + 4}`} stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
          : <path d={`M84 ${mouthY} Q104 ${mouthY + 10} 118 ${mouthY - 6}`} stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
  const showMouth = art.species !== 'magpie' && art.species !== 'owl'
  return (<>
    {art.species === 'raccoon' && <path d="M52 84 Q76 66 100 80 Q124 66 148 84 Q140 108 112 98 Q100 92 88 98 Q60 108 52 84Z" fill="#2b2623" />}
    {art.species === 'badger' && (<><path d="M96 54 L104 54 L108 96 L92 96Z" fill={art.belly} /><path d="M70 60 L80 60 L82 104 L62 96Z" fill={art.belly} opacity="0.9" /><path d="M130 60 L120 60 L118 104 L138 96Z" fill={art.belly} opacity="0.9" /></>)}
    <ellipse cx="78" cy="88" rx={owl ? 15 : 12} ry={owl ? 15 : 13} fill={eyeFill} {...S} />
    <ellipse cx="122" cy="88" rx={owl ? 15 : 12} ry={owl ? 15 : 13} fill={eyeFill} {...S} />
    <circle cx="80" cy="90" r="6" fill={INK} /><circle cx="120" cy="90" r="6" fill={INK} />
    <circle cx="82" cy="87" r="2" fill="#fff" /><circle cx="122" cy="87" r="2" fill="#fff" />
    {lid && (<><path d="M64 84 Q78 74 92 84 L92 76 Q78 66 64 76Z" fill={art.fur} {...S} /><path d="M108 84 Q122 74 136 84 L136 76 Q122 66 108 76Z" fill={art.fur} {...S} /></>)}
    {brow}
    <Muzzle sp={art.species} f={art.fur} b={art.belly} />
    {showMouth && mouth}
  </>)
}

function Accessory({ art }: { art: ArtSpec }): ReactNode {
  switch (art.accessory) {
    case 'bandana':
      return (<><path d="M54 66 Q100 44 146 66 L146 78 Q100 58 54 78Z" fill="#b8302a" {...S} /><path d="M146 70 L168 62 L162 84 Z" fill="#b8302a" {...S} /><path d="M80 154 L120 154 L100 176 Z" fill="#b8302a" {...S} /></>)
    case 'hood':
      return <path d="M44 120 Q38 40 100 34 Q162 40 156 120 Q150 70 100 62 Q50 70 44 120Z" fill={art.tunic} {...S} />
    case 'eyepatch':
      return (<><path d="M54 64 L146 100" stroke={INK} strokeWidth="4" /><ellipse cx="122" cy="90" rx="15" ry="14" fill="#1b1512" {...S} /></>)
    case 'feather':
      return (<><path d="M60 66 Q100 36 140 66 Q100 54 60 66Z" fill="#3b5a3a" {...S} /><path d="M128 58 Q170 40 162 14 Q140 28 128 58Z" fill="#d9c27a" {...S} /></>)
    case 'scar':
      return (<><path d="M136 96 L146 124" stroke="#7a1f1f" strokeWidth="4" strokeLinecap="round" /><path d="M130 104 L144 104 M132 114 L146 114" stroke="#7a1f1f" strokeWidth="3" strokeLinecap="round" /></>)
    case 'crown':
      return <path d="M62 60 L66 28 L84 46 L100 22 L116 46 L134 28 L138 60 Z" fill="#f2cf66" {...S} />
    case 'helm':
      return (<><path d="M54 74 Q100 20 146 74 Q100 58 54 74Z" fill="#8c8f96" {...S} /><path d="M98 34 L102 34 L102 62 L98 62Z" fill="#6d7077" {...S} /></>)
    case 'monocle':
      return (<><circle cx="122" cy="90" r="17" fill="rgba(240,230,190,0.25)" stroke="#e6c46a" strokeWidth="4" /><path d="M134 102 Q150 130 142 160" stroke="#e6c46a" strokeWidth="2.5" fill="none" /></>)
    default:
      return null
  }
}

export const CharacterArt = memo(function CharacterArt({ art, className }: { art: ArtSpec; className?: string }) {
  const sp = art.species
  const f = art.fur
  const small = sp === 'tortoise'
  return (
    <svg viewBox="0 0 200 220" className={className} role="img" aria-label={`${sp} character portrait`}>
      <Behind sp={sp} f={f} b={art.belly} trim={art.trim} />
      {art.accessory === 'cape' && <path d="M24 214 Q20 150 60 134 L140 134 Q180 150 176 214Z" fill="#6e1f2a" {...S} />}
      {/* shoulders + jersey */}
      <path d="M28 220 Q30 160 76 150 L124 150 Q170 160 172 220Z" fill={art.tunic} {...S} />
      <path d="M84 150 L100 172 L116 150" fill="none" stroke={art.trim} strokeWidth="6" strokeLinejoin="round" />
      <path d="M44 196 L156 196" stroke={art.trim} strokeWidth="5" opacity="0.8" />
      <circle cx="100" cy="206" r="7" fill={art.trim} {...S} strokeWidth={2} />
      {/* neck */}
      <rect x="82" y="136" width="36" height="22" rx="8" fill={art.belly} {...S} />
      <Ears sp={sp} f={f} b={art.belly} />
      <Horns sp={sp} accessory={art.accessory} trim={art.trim} />
      {/* head */}
      <ellipse cx="100" cy="100" rx={small ? 42 : 50} ry={small ? 38 : 46} fill={f} {...S} />
      {sp === 'bat' && <ellipse cx="100" cy="104" rx="34" ry="30" fill={art.belly} opacity="0.35" />}
      <Face art={art} />
      <Accessory art={art} />
      {/* soft light */}
      <ellipse cx="78" cy="66" rx="16" ry="8" fill="#fff" opacity="0.14" transform="rotate(-20 78 66)" />
    </svg>
  )
})
