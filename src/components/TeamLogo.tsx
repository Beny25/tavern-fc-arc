import { Crown, Hand, Shield, Sparkles, Sword, Trophy } from 'lucide-react'

export const TEAM_LOGOS = [
  { name:'Golden Shield', bg:'#7a1f2a', fg:'#f6dc86', Icon:Shield },
  { name:'Bandit Crown', bg:'#173d2c', fg:'#f0d078', Icon:Crown },
  { name:'Tavern Sword', bg:'#263d5c', fg:'#ffe4b8', Icon:Sword },
  { name:'Keeper Glove', bg:'#5c2d12', fg:'#ffd166', Icon:Hand },
  { name:'Trophy Mug', bg:'#3b2a5c', fg:'#f6dc86', Icon:Trophy },
  { name:'Emerald Spark', bg:'#0f4c4c', fg:'#a7f3d0', Icon:Sparkles },
  { name:'Crimson Shield', bg:'#8a3324', fg:'#fff1c2', Icon:Shield },
  { name:'Midnight Crown', bg:'#111827', fg:'#c4b5fd', Icon:Crown },
]
export function TeamLogo({logoId,size=54}:{logoId:number;size?:number}) {
  const l=TEAM_LOGOS[logoId]??TEAM_LOGOS[0]; const Icon=l.Icon
  return <div aria-label={l.name} className="flex shrink-0 items-center justify-center border-2 shadow-lg" style={{width:size,height:size,background:`linear-gradient(145deg,${l.bg},#120b06)`,borderColor:l.fg,borderRadius:'18% 18% 42% 42%',color:l.fg}}><Icon size={size*.52}/></div>
}
