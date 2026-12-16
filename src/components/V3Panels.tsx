import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Crown, Hand, Shield, ShoppingBag, Sparkles, Sword, Trophy, X } from 'lucide-react'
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
import { pickDailySecret } from '@/lib/daily'
import { useGame } from '@/state/GameContext'

function secretHex():Hex { const b=new Uint8Array(32);crypto.getRandomValues(b);return `0x${[...b].map(x=>x.toString(16).padStart(2,'0')).join('')}` }
const premiumKey=(a:string,nonce:bigint)=>`tavernfc.premium-secret.${a.toLowerCase()}.${nonce}`

type PackDef={type:number;label:string;desc:string;Icon:typeof Sword;bg:string;accent:string}
const ODDS=[['Common','60%','#d8d2c4'],['Rare','28%','#6db3f2'],['Epic','10%','#c792ea'],['Legendary','2%','#f0d078']] as const

/** Single-pack swipe carousel (CSS scroll-snap only — light on mobile). */
export function PremiumPackCarousel({packs,priceLabel,disabled,busy,busyLabel,onOpen}:{packs:PackDef[];priceLabel:string;disabled?:boolean;busy?:boolean;busyLabel?:string;onOpen:(type:number)=>void}){
 const [index,setIndex]=useState(0); const track=useRef<HTMLDivElement>(null)
 const go=(i:number)=>{const n=Math.max(0,Math.min(packs.length-1,i));setIndex(n);const el=track.current;if(el)el.scrollTo({left:n*el.clientWidth,behavior:'smooth'})}
 const pack=packs[index]
 return <div className="mx-auto w-full max-w-[380px]">
  <div ref={track} onScroll={e=>{const el=e.currentTarget;const i=Math.round(el.scrollLeft/Math.max(1,el.clientWidth));if(i!==index)setIndex(Math.max(0,Math.min(packs.length-1,i)))}}
   className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [touch-action:pan-x_pan-y]" aria-label="Premium pack carousel">
   {packs.map(p=><div key={p.type} className="min-w-full snap-center px-1 py-1">
    <div className="relative mx-auto aspect-[3/4] max-h-[430px] w-full max-w-[320px] overflow-hidden rounded-[26px] border-2 border-gold/60 shadow-[0_24px_50px_-20px_rgba(0,0,0,.9)]" style={{background:p.bg}}>
     <div className="absolute inset-0 opacity-25" style={{background:'repeating-linear-gradient(115deg,transparent 0 14px,rgba(255,220,150,.14) 14px 15px)'}}/>
     <div className="absolute inset-0" style={{background:'linear-gradient(160deg,rgba(255,230,170,.22),transparent 42%,rgba(0,0,0,.55) 88%)'}}/>
     <div className="absolute -right-9 top-5 rotate-45 bg-gold px-10 py-1 font-display text-[10px] font-black tracking-[0.2em] text-ink">PREMIUM</div>
     <div className="relative flex h-full flex-col items-center px-5 py-6 text-center">
      <div className="font-display text-[11px] font-black tracking-[0.34em] text-gold-hi">TAVERN FC</div>
      <div className="mt-1 text-[10px] font-bold tracking-[0.28em] text-parchment/60">ARC EDITION</div>
      <div className="mt-7 flex h-28 w-28 items-center justify-center rounded-full border-2 bg-black/45" style={{borderColor:p.accent,boxShadow:`0 0 44px ${p.accent}55`}}>
       <p.Icon size={56} style={{color:p.accent}} aria-hidden/>
      </div>
      <div className="mt-6 font-display text-4xl font-black leading-none text-cream">{p.label.replace(' Pack','')}</div>
      <div className="font-display text-2xl font-black tracking-[0.3em]" style={{color:p.accent}}>PACK</div>
      <p className="mt-3 text-sm text-parchment/85">{p.desc}</p>
      <div className="mt-auto flex gap-2 text-[10px] font-black tracking-wider">
       <span className="rounded-full border border-gold/50 bg-black/50 px-2.5 py-1 text-gold-hi">1 CARD</span>
       <span className="rounded-full border border-gold/50 bg-black/50 px-2.5 py-1 text-gold-hi">TRADABLE NFT</span>
      </div>
     </div>
    </div>
   </div>)}
  </div>
  <div className="mt-2 flex items-center justify-between">
   <button type="button" aria-label="Previous pack" disabled={index===0} onClick={()=>go(index-1)} className="btn-ghost flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"><ChevronLeft size={20}/></button>
   <div className="flex flex-col items-center gap-1.5">
    <div className="flex gap-1.5">{packs.map((p,i)=><button key={p.type} type="button" aria-label={p.label} aria-current={i===index} onClick={()=>go(i)} className={`h-2 rounded-full transition-all ${i===index?'w-6 bg-gold-hi':'w-2 bg-parchment/30'}`}/>)}</div>
    <span className="text-[11px] font-bold tracking-wider text-parchment/55">SWIPE TO EXPLORE</span>
   </div>
   <button type="button" aria-label="Next pack" disabled={index===packs.length-1} onClick={()=>go(index+1)} className="btn-ghost flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30"><ChevronRight size={20}/></button>
  </div>
  <div className="mt-3 grid grid-cols-4 gap-1.5 text-center" aria-label="Pack odds">
   {ODDS.map(([name,pct,color])=><div key={name} className="rounded-lg border border-white/10 bg-black/40 px-1 py-1.5">
    <div className="text-[10px] font-black tracking-wide" style={{color}}>{name.toUpperCase()}</div>
    <div className="font-display text-sm font-extrabold text-cream">{pct}</div>
   </div>)}
  </div>
  <button type="button" disabled={disabled||busy} onClick={()=>onOpen(pack.type)} className="btn-gold mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm sm:text-base">
   {busy?(busyLabel??'OPENING…'):<>OPEN {pack.label.toUpperCase()} · {priceLabel} test USDC</>}
  </button>
  <p className="mt-2 text-center text-xs leading-snug text-parchment/60">Price + gas. Commit-reveal, no re-roll — reveal after commit or the pack is forfeited.</p>
 </div>
}

export function V3Panels({section='all'}:{section?:'all'|'packs'|'marketplace'}={}){
 const {mode,roster}=useGame(); const {address,chainId}=useAccount(); const {switchChainAsync}=useSwitchChain()
 const {writeContractAsync,data:hash,reset}=useWriteContract(); const receipt=useWaitForTransactionReceipt({hash,chainId:ARC_CHAIN_ID})
 const [error,setError]=useState<string>(); const [busy,setBusy]=useState(false)
 const [action,setAction]=useState<string>(); const [revealCard,setRevealCard]=useState<OwnedCard>(); const [stage,setStage]=useState(0)
 const [listToken,setListToken]=useState(''); const [listPrice,setListPrice]=useState('1')
 const [txPhase,setTxPhase]=useState<'wallet'|'confirming'>(); const [txTimedOut,setTxTimedOut]=useState(false); const [busyKey,setBusyKey]=useState(0)
 const handled=useRef<string>(); const attempt=useRef(0)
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
 const premiumOwned=useMemo(()=>roster.cards.filter(c=>c.premium&&c.tokenId),[roster.cards])

 const refetchAll=()=>Promise.race([Promise.all([teamQ.refetch(),premiumQ.refetch(),nonceQ.refetch(),listingsQ.refetch(),proceedsQ.refetch(),roster.refetch()]),new Promise(r=>setTimeout(r,15_000))])
 async function send(label:string,fn:()=>Promise<unknown>){
  const myAttempt=++attempt.current
  setError(undefined);setTxTimedOut(false);setBusy(true);setAction(label);setTxPhase('wallet');setBusyKey(k=>k+1)
  try{ if(chainId!==ARC_CHAIN_ID) await switchChainAsync({chainId:ARC_CHAIN_ID}); await fn(); if(attempt.current!==myAttempt)return; setTxPhase('confirming') }
  catch(e){if(attempt.current!==myAttempt)return;setBusy(false);setTxPhase(undefined);const t=friendlyError(e);if(!t.startsWith('Transaction cancelled'))setError(t)}
 }
 // Watchdog: hung wallet prompt / receipt must not trap OPENING…/REVEALING… forever.
 useEffect(()=>{
  if(!busy||!txPhase)return
  const t=setTimeout(()=>{attempt.current+=1;setBusy(false);setTxPhase(undefined);setTxTimedOut(true)
   setError(txPhase==='confirming'?'Confirmation is taking unusually long. The transaction may still land — tap Check status before retrying, so you do not pay twice.':'Wallet took too long to respond. Check status before retrying.')
   if(txPhase==='wallet')reset(); void refetchAll()},txPhase==='confirming'?120_000:90_000)
  return()=>clearTimeout(t)
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[busyKey,txPhase])
 const checkStatus=async()=>{setError(undefined);await Promise.allSettled([receipt.refetch(),refetchAll()]);setTxTimedOut(false)}
 useEffect(()=>{
  if(!hash||handled.current===hash)return
  if(receipt.isError){handled.current=hash;setBusy(false);setTxPhase(undefined);setTxTimedOut(true);setError('Could not confirm the transaction (network/RPC error). Tap Check status — if it landed, this panel updates; if not, retry.');void refetchAll();return}
  if(!receipt.isSuccess)return; handled.current=hash
  void (async()=>{
   if(receipt.data?.status==='reverted'){setTxTimedOut(true);setError('The transaction reverted onchain. Tap Check status, then retry if the action is still needed.');await refetchAll();setBusy(false);setTxPhase(undefined);reset();return}
   if(action==='revealPremium'&&receipt.data){
     for(const log of receipt.data.logs){try{const d=decodeEventLog({abi:cardsAbi,data:log.data,topics:log.topics});if(d.eventName==='PremiumPackRevealed'){const id=(d.args as {tokenId:bigint}).tokenId; /* card details from roster after refetch below */ localStorage.setItem('tavernfc.last-premium',id.toString())}}catch{}}
   }
   await refetchAll()
   setBusy(false);setTxPhase(undefined);setTxTimedOut(false);setError(undefined);reset()
  })()
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[receipt.isSuccess,receipt.isError,hash,action])
 useEffect(()=>{
  if(action!=='revealPremium'||busy)return
  const id=localStorage.getItem('tavernfc.last-premium'); if(!id)return
  const card=roster.cards.find(c=>c.tokenId===id); if(card&&revealCard?.tokenId!==id){setRevealCard(card);setStage(0);localStorage.removeItem('tavernfc.last-premium')}
 },[roster.cards,action,busy,revealCard])
 useEffect(()=>{if(!revealCard)return;const a=setTimeout(()=>setStage(1),900);const b=setTimeout(()=>setStage(2),1600);return()=>{clearTimeout(a);clearTimeout(b)}},[revealCard])

 if(mode!=='wallet'||!address) return null
 const packs:PackDef[]=[{type:0,label:'Player Pack',desc:'Outfield cartoon NFT — FW, MF or DF',Icon:Sword,bg:'linear-gradient(170deg,#4a2c10,#1d1207 55%,#0a0603)',accent:'#f0d078'},{type:1,label:'GK Pack',desc:'Goalkeeper cartoon NFT — your last wall',Icon:Hand,bg:'linear-gradient(170deg,#0f3a3a,#0a1f22 55%,#05090a)',accent:'#7fe3d0'},{type:2,label:'Coach Pack',desc:'Coach cartoon NFT — tactics with trade-offs',Icon:Crown,bg:'linear-gradient(170deg,#3a1f4d,#1d1029 55%,#0a0612)',accent:'#c792ea'}]
 return <>
  {section!=='marketplace'&&team?.exists&&<section className="panel p-5 sm:p-6">
   <h2 className="text-center font-display text-xl font-black tracking-wide text-cream">PACK STORE</h2>
   <p className="mt-1 text-center text-sm text-parchment/75">Optional extra collectibles: premium cards are tradable, but cannot be fielded in your team or the Arena — free soulbound cards are the core game.</p>
   {pending?<div className="mt-4 text-center">{secret?<button disabled={busy} className="btn-gold min-h-[52px] rounded-xl px-8" onClick={()=>void send('revealPremium',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'revealPremiumPack',args:[secret],chainId:ARC_CHAIN_ID}))}>{busy?(txPhase==='wallet'?'CONFIRM IN WALLET...':'REVEALING...'):`REVEAL ${packs[pendingType??0].label.toUpperCase()}`}</button>:<p className="text-ember">Pack committed, but its secret is not on this device.</p>}</div>
   :<div className="mt-4"><PremiumPackCarousel packs={packs} priceLabel={priceQ.data?formatEther(priceQ.data):'0.5'} busy={busy} busyLabel={txPhase==='wallet'?'CONFIRM IN WALLET…':'OPENING…'} disabled={nonceQ.data===undefined||priceQ.data===undefined}
     onOpen={type=>void send('commitPremium',async()=>{const nonce=nonceQ.data!;const sec=pickDailySecret(localStorage.getItem(premiumKey(address,nonce)),secretHex);localStorage.setItem(premiumKey(address,nonce),sec);const commitment=keccak256(encodeAbiParameters([{type:'address'},{type:'bytes32'},{type:'uint8'},{type:'uint256'}],[address,sec,type,nonce]));await writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'commitPremiumPack',args:[type,commitment],value:priceQ.data!,chainId:ARC_CHAIN_ID})})}/></div>}
   {busy&&<p className="mt-3 flex items-center gap-2 text-sm text-parchment/85" role="status"><Spinner/> {txPhase==='wallet'?'Confirm in your wallet…':'Confirming on Arc Testnet…'}</p>}
   {error&&<div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
   {txTimedOut&&!busy&&<button type="button" className="btn-ghost mt-2 min-h-[44px] rounded-lg px-4 text-sm" onClick={()=>void checkStatus()}>CHECK STATUS FIRST</button>}
  </section>}

  {section==='marketplace'&&!team&&<section className="panel p-5 text-center text-parchment/70 sm:p-6">Reading your team from Arc Testnet…</section>}
  {section==='marketplace'&&team&&!team.exists&&<section className="panel p-5 text-center sm:p-6"><h2 className="font-display text-lg font-extrabold text-cream">Create your team first</h2><p className="mt-1 text-sm text-parchment/75">The premium marketplace opens after your onchain team exists. Use the Create team button in the header.</p></section>}
  {section!=='packs'&&team?.exists&&<section className="panel p-5 sm:p-6">
   <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-cream"><ShoppingBag className="text-gold-hi"/> Premium Marketplace</h2>
   <p className="mt-1 text-sm text-parchment/75">Premium collectible NFT only — tradable extras, not usable in the Arena. Free soulbound cards cannot be listed. Tavern fee 0%.</p>
   {premiumOwned.length>0&&<div className="mt-4 flex flex-wrap gap-2"><select value={listToken} onChange={e=>setListToken(e.target.value)} className="rounded-lg bg-black/60 px-3 py-2 text-cream"><option value="">Choose premium card</option>{premiumOwned.map(c=><option key={c.tokenId} value={c.tokenId}>#{c.tokenId} {c.kind==='player'?PLAYER_TEMPLATES[c.templateId].name:COACH_TEMPLATES[c.templateId].name} · {c.rarity}</option>)}</select><input value={listPrice} onChange={e=>setListPrice(e.target.value)} inputMode="decimal" className="w-28 rounded-lg bg-black/60 px-3 py-2 text-cream" aria-label="Price test USDC"/><button disabled={!listToken||busy} className="btn-gold rounded-lg px-5" onClick={()=>void send('list',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'listPremium',args:[BigInt(listToken),parseEther(listPrice)],chainId:ARC_CHAIN_ID}))}>List</button></div>}
   {proceedsQ.data!==undefined&&proceedsQ.data>0n&&<button className="btn-ghost mt-3 rounded-lg px-4 py-2" disabled={busy} onClick={()=>void send('withdraw',()=>writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'withdrawProceeds',chainId:ARC_CHAIN_ID}))}>Withdraw {formatEther(proceedsQ.data)} test USDC</button>}
   <div className="mt-4 grid gap-3 sm:grid-cols-3">{listingIds.map((id,i)=>{const rec=listingCardsQ.data?.[i]?.result as {kind:number;templateId:number;rarity:number}|undefined;const seller=listingsQ.data![1][i];const price=listingsQ.data![2][i];const mine=seller.toLowerCase()===address.toLowerCase();return <div key={id.toString()} className="panel-inner p-3">{rec&&(rec.kind===0?<PlayerCard template={PLAYER_TEMPLATES[rec.templateId]} rarity={RARITY_BY_INDEX[rec.rarity]} premium size="sm"/>:<CoachCard template={COACH_TEMPLATES[rec.templateId]} rarity={RARITY_BY_INDEX[rec.rarity]} premium size="sm"/>)}<div className="mt-2 text-sm text-parchment/75">#{id.toString()} · {formatEther(price)} test USDC</div><button disabled={busy} className="btn-gold mt-2 w-full rounded-lg py-2" onClick={()=>void send(mine?'cancel':'buy',()=>mine?writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'cancelListing',args:[id],chainId:ARC_CHAIN_ID}):writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'buyPremium',args:[id],value:price,chainId:ARC_CHAIN_ID}))}>{mine?'Cancel listing':'Buy'}</button></div>})}</div>
   {listingIds.length===0&&<p className="mt-3 text-sm text-parchment/60">No premium cards listed yet.</p>}
   {busy&&<p className="mt-3 flex items-center gap-2 text-sm text-parchment/85" role="status"><Spinner/> {txPhase==='wallet'?'Confirm in your wallet…':'Confirming on Arc Testnet…'}</p>}
   {error&&<div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
   {txTimedOut&&!busy&&<button type="button" className="btn-ghost mt-2 min-h-[44px] rounded-lg px-4 text-sm" onClick={()=>void checkStatus()}>CHECK STATUS FIRST</button>}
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
