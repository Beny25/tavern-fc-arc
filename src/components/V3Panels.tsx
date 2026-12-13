import { motion } from 'framer-motion'
import { Crown, Hand, Shield, ShoppingBag, Sparkles, Sword, Trophy, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { decodeEventLog, encodeAbiParameters, formatEther, keccak256, parseEther, type Address, type Hex } from 'viem'
import { useAccount, useReadContract, useReadContracts, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { CoachCard } from '@/components/cards/CoachCard'
import { PlayerCard } from '@/components/cards/PlayerCard'
import { RARITY_STYLE } from '@/components/cards/rarity'
import { ErrorNote, Spinner } from '@/components/ui/bits'
import { COACH_TEMPLATES } from '@/game/data/coaches'
import { PLAYER_TEMPLATES } from '@/game/data/players'
import type { OwnedCard } from '@/game/types'
import { friendlyError } from '@/hooks/useStarterClaim'
import { ARC_CHAIN_ID, CARDS_ADDRESS, RARITY_BY_INDEX, cardsAbi } from '@/lib/contract'
import { useGame } from '@/state/GameContext'

const LOGOS = [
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
  const l=LOGOS[logoId]??LOGOS[0]; const Icon=l.Icon
  return <div aria-label={l.name} className="flex shrink-0 items-center justify-center border-2 shadow-lg" style={{width:size,height:size,background:`linear-gradient(145deg,${l.bg},#120b06)`,borderColor:l.fg,borderRadius:'18% 18% 42% 42%',color:l.fg}}><Icon size={size*.52}/></div>
}
function secretHex():Hex { const b=new Uint8Array(32);crypto.getRandomValues(b);return `0x${[...b].map(x=>x.toString(16).padStart(2,'0')).join('')}` as Hex }
const premiumKey=(a:string,nonce:bigint)=>`tavernfc.premium-secret.${a.toLowerCase()}.${nonce}`

export function V3Panels(){
 const {mode,roster}=useGame(); const {address,chainId}=useAccount(); const {switchChainAsync}=useSwitchChain()
 const {writeContractAsync,data:hash,reset}=useWriteContract(); const receipt=useWaitForTransactionReceipt({hash,chainId:ARC_CHAIN_ID})
 const [name,setName]=useState(''); const [logoId,setLogoId]=useState(0); const [error,setError]=useState<string>(); const [busy,setBusy]=useState(false)
 const [action,setAction]=useState<string>(); const [revealCard,setRevealCard]=useState<OwnedCard>(); const [stage,setStage]=useState(0)
 const [listToken,setListToken]=useState(''); const [listPrice,setListPrice]=useState('1')
 const handled=useRef<string>()
 const enabled=mode==='wallet'&&!!address&&!!CARDS_ADDRESS
 const teamQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'teamOf',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const premiumQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'premiumState',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const nonceQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'premiumNonce',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const priceQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'PREMIUM_PACK_PRICE',chainId:ARC_CHAIN_ID,query:{enabled}})
 const listingsQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'activeListings',chainId:ARC_CHAIN_ID,query:{enabled}})
 const proceedsQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'proceeds',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const listingIds=listingsQ.data?.[0]??[]
 const listingCardsQ=useReadContracts({contracts:listingIds.map(id=>({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'cardOf',args:[id],chainId:ARC_CHAIN_ID})),query:{enabled:enabled&&listingIds.length>0}})
 const team=teamQ.data?{name:teamQ.data[0],logoId:teamQ.data[1],exists:teamQ.data[2]}:undefined
 const pending=premiumQ.data?.[0]; const pendingType=premiumQ.data?.[1]; const pendingNonce=premiumQ.data?.[2]
 const secret=address&&pending&&pendingNonce!==undefined?localStorage.getItem(premiumKey(address,pendingNonce)) as Hex|null:undefined
 const validName=/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(name)&&name.length>=3&&name.length<=20
 const premiumOwned=useMemo(()=>roster.cards.filter(c=>c.premium&&c.tokenId),[roster.cards])

 async function send(label:string,fn:()=>Promise<unknown>){
  setError(undefined);setBusy(true);setAction(label)
  try{ if(chainId!==ARC_CHAIN_ID) await switchChainAsync({chainId:ARC_CHAIN_ID}); await fn() }
  catch(e){setBusy(false);const t=friendlyError(e);if(!t.startsWith('Transaction cancelled'))setError(t)}
 }
 useEffect(()=>{
  if(!receipt.isSuccess||!hash||handled.current===hash)return; handled.current=hash
  void (async()=>{
   if(action==='revealPremium'&&receipt.data){
     for(const log of receipt.data.logs){try{const d=decodeEventLog({abi:cardsAbi,data:log.data,topics:log.topics});if(d.eventName==='PremiumPackRevealed'){const id=(d.args as {tokenId:bigint}).tokenId; /* card details from roster after refetch below */ localStorage.setItem('tavernfc.last-premium',id.toString())}}catch{}}
   }
   await Promise.all([teamQ.refetch(),premiumQ.refetch(),nonceQ.refetch(),listingsQ.refetch(),proceedsQ.refetch(),roster.refetch()])
   setBusy(false);reset()
  })()
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[receipt.isSuccess,hash,action])
 useEffect(()=>{
  if(action!=='revealPremium'||busy)return
  const id=localStorage.getItem('tavernfc.last-premium'); if(!id)return
  const card=roster.cards.find(c=>c.tokenId===id); if(card&&revealCard?.tokenId!==id){setRevealCard(card);setStage(0);localStorage.removeItem('tavernfc.last-premium')}
 },[roster.cards,action,busy,revealCard])
 useEffect(()=>{if(!revealCard)return;const a=setTimeout(()=>setStage(1),900);const b=setTimeout(()=>setStage(2),1600);return()=>{clearTimeout(a);clearTimeout(b)}},[revealCard])

 if(mode!=='wallet'||!address) return null
 const packs=[{type:0,label:'Player Pack',desc:'Outfield cartoon NFT',Icon:Sword},{type:1,label:'GK Pack',desc:'Goalkeeper cartoon NFT',Icon:Hand},{type:2,label:'Coach Pack',desc:'Coach cartoon NFT',Icon:Crown}]
 return <>
  <section className="panel p-5 sm:p-6">
   <h2 className="font-display text-lg font-extrabold text-cream">Your Tavern Team</h2>
   {team?.exists?<div className="mt-3 flex items-center gap-4"><TeamLogo logoId={team.logoId} size={64}/><div><div className="font-display text-2xl font-black text-gold-hi">{team.name}</div><div className="text-sm text-parchment/70">Unique name + logo saved onchain.</div></div></div>
   :<div className="mt-3 space-y-4"><p className="text-sm text-parchment/75">Create your team first. Name 3–20 characters, letters, numbers and single spaces only. No symbols. Unique onchain.</p>
    <input value={name} onChange={e=>setName(e.target.value)} maxLength={20} placeholder="Bandit FC" className="w-full rounded-xl border border-gold/30 bg-black/50 px-4 py-3 text-cream outline-none"/>
    <div className="flex flex-wrap gap-3">{LOGOS.map((l,i)=><button key={l.name} type="button" title={l.name} onClick={()=>setLogoId(i)} className={`rounded-2xl p-1 ${logoId===i?'ring-2 ring-gold-hi':'opacity-70'}`}><TeamLogo logoId={i}/></button>)}</div>
    <button disabled={!validName||busy} className="btn-gold min-h-[52px] rounded-xl px-8" onClick={()=>void send('team',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'createTeam',args:[name,logoId],chainId:ARC_CHAIN_ID}))}>{busy&&action==='team'?<Spinner className="h-5 w-5"/>:'CREATE TEAM'}</button>
   </div>}
   {error&&<div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
  </section>

  {team?.exists&&<section className="panel p-5 sm:p-6">
   <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-cream"><Sparkles className="text-gold-hi"/> Premium Packs</h2>
   <p className="mt-1 text-sm text-parchment/75">Tradable Premium NFT cartoon cards. Honest odds: Common 60% · Rare 28% · Epic 10% · Legendary 2%. Commit-reveal, no re-roll. Price {priceQ.data?formatEther(priceQ.data):'0.5'} test USDC + gas. Unrevealed packs are forfeited.</p>
   {pending?<div className="mt-4">{secret?<button disabled={busy} className="btn-gold min-h-[52px] rounded-xl px-8" onClick={()=>void send('revealPremium',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'revealPremiumPack',args:[secret],chainId:ARC_CHAIN_ID}))}>{busy?'REVEALING...':`REVEAL ${packs[pendingType??0].label.toUpperCase()}`}</button>:<p className="text-ember">Pack committed, but its secret is not on this device.</p>}</div>
   :<div className="mt-4 grid gap-3 sm:grid-cols-3">{packs.map(p=><button key={p.type} disabled={busy||nonceQ.data===undefined||priceQ.data===undefined} onClick={()=>void send('commitPremium',async()=>{const nonce=nonceQ.data!;const sec=secretHex();localStorage.setItem(premiumKey(address,nonce),sec);const commitment=keccak256(encodeAbiParameters([{type:'address'},{type:'bytes32'},{type:'uint8'},{type:'uint256'}],[address as Address,sec,p.type,nonce]));await writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'commitPremiumPack',args:[p.type,commitment],value:priceQ.data!,chainId:ARC_CHAIN_ID})})} className="panel-inner p-4 text-left hover:border-gold/60"><p.Icon className="text-gold-hi"/><div className="mt-2 font-display font-extrabold text-cream">{p.label}</div><div className="text-sm text-parchment/70">{p.desc}</div><div className="mt-2 font-bold text-gold-hi">Commit pack</div></button>)}</div>}
  </section>}

  {team?.exists&&<section className="panel p-5 sm:p-6">
   <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-cream"><ShoppingBag className="text-gold-hi"/> Premium Marketplace</h2>
   <p className="mt-1 text-sm text-parchment/75">Premium NFT only. Free soulbound cards cannot be listed. Tavern fee 0%.</p>
   {premiumOwned.length>0&&<div className="mt-4 flex flex-wrap gap-2"><select value={listToken} onChange={e=>setListToken(e.target.value)} className="rounded-lg bg-black/60 px-3 py-2 text-cream"><option value="">Choose premium card</option>{premiumOwned.map(c=><option key={c.tokenId} value={c.tokenId}>#{c.tokenId} {c.kind==='player'?PLAYER_TEMPLATES[c.templateId].name:COACH_TEMPLATES[c.templateId].name} · {c.rarity}</option>)}</select><input value={listPrice} onChange={e=>setListPrice(e.target.value)} inputMode="decimal" className="w-28 rounded-lg bg-black/60 px-3 py-2 text-cream" aria-label="Price test USDC"/><button disabled={!listToken||busy} className="btn-gold rounded-lg px-5" onClick={()=>void send('list',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'listPremium',args:[BigInt(listToken),parseEther(listPrice)],chainId:ARC_CHAIN_ID}))}>List</button></div>}
   {proceedsQ.data!==undefined&&proceedsQ.data>0n&&<button className="btn-ghost mt-3 rounded-lg px-4 py-2" disabled={busy} onClick={()=>void send('withdraw',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'withdrawProceeds',chainId:ARC_CHAIN_ID}))}>Withdraw {formatEther(proceedsQ.data)} test USDC</button>}
   <div className="mt-4 grid gap-3 sm:grid-cols-3">{listingIds.map((id,i)=>{const rec=listingCardsQ.data?.[i]?.result as {kind:number;templateId:number;rarity:number}|undefined;const seller=listingsQ.data![1][i];const price=listingsQ.data![2][i];const mine=seller.toLowerCase()===address.toLowerCase();return <div key={id.toString()} className="panel-inner p-3">{rec&&(rec.kind===0?<PlayerCard template={PLAYER_TEMPLATES[rec.templateId]} rarity={RARITY_BY_INDEX[rec.rarity]} premium size="sm"/>:<CoachCard template={COACH_TEMPLATES[rec.templateId]} rarity={RARITY_BY_INDEX[rec.rarity]} premium size="sm"/>)}<div className="mt-2 text-sm text-parchment/75">#{id.toString()} · {formatEther(price)} test USDC</div><button disabled={busy} className="btn-gold mt-2 w-full rounded-lg py-2" onClick={()=>void send(mine?'cancel':'buy',()=>mine?writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'cancelListing',args:[id],chainId:ARC_CHAIN_ID}):writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'buyPremium',args:[id],value:price,chainId:ARC_CHAIN_ID}))}>{mine?'Cancel listing':'Buy'}</button></div>})}</div>
   {listingIds.length===0&&<p className="mt-3 text-sm text-parchment/60">No premium cards listed yet.</p>}
  </section>}

  {revealCard&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" role="dialog" aria-label="Premium reveal">
   <button aria-label="Close" className="absolute right-4 top-4 text-cream" onClick={()=>setRevealCard(undefined)}><X/></button>
   <div className="relative flex flex-col items-center">
    {stage<2?<motion.div animate={stage===0?{x:[0,-8,8,-6,6,0],rotate:[0,-2,2,-1,1,0]}:{scale:[1,1.06,1]}} transition={{duration:.8,repeat:stage===0?Infinity:0}} className="relative flex h-[320px] w-[228px] items-center justify-center overflow-hidden rounded-3xl border-2 bg-gradient-to-br from-[#3a2410] to-black" style={{borderColor:RARITY_STYLE[revealCard.rarity].color,boxShadow:`0 0 60px ${RARITY_STYLE[revealCard.rarity].glow}`}}>
      <Sparkles size={72} style={{color:RARITY_STYLE[revealCard.rarity].color}}/>
      {stage===1&&<svg className="absolute inset-0 h-full w-full" viewBox="0 0 228 320"><path d="M114 0 L96 90 L132 150 L88 230 L118 320 M96 90 L20 130 M132 150 L210 110 M88 230 L10 270" stroke={RARITY_STYLE[revealCard.rarity].color} strokeWidth="4" fill="none"/></svg>}
    </motion.div>
    :<motion.div initial={{scale:.6,opacity:0,rotate:-4}} animate={{scale:1,opacity:1,rotate:0}} transition={{type:'spring',stiffness:160,damping:14}} className="relative">
      {Array.from({length:18}).map((_,i)=><motion.span key={i} className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full" style={{background:RARITY_STYLE[revealCard.rarity].color}} initial={{x:0,y:0,opacity:1}} animate={{x:Math.cos(i)*150,y:Math.sin(i)*190,opacity:0}} transition={{duration:.9}}/>)}
      {revealCard.kind==='player'?<PlayerCard template={PLAYER_TEMPLATES[revealCard.templateId]} rarity={revealCard.rarity} premium size="lg"/>:<CoachCard template={COACH_TEMPLATES[revealCard.templateId]} rarity={revealCard.rarity} premium size="lg"/>}
    </motion.div>}
    <div className="mt-4 font-display text-xl font-black" style={{color:RARITY_STYLE[revealCard.rarity].color}}>{stage<2?'Opening premium pack...':`${revealCard.rarity} Premium NFT`}</div>
   </div></div>}
 </>
}
