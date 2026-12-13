import { Plus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAccount, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { TEAM_LOGOS, TeamLogo } from '@/components/TeamLogo'
import { ErrorNote, Spinner } from '@/components/ui/bits'
import { friendlyError } from '@/hooks/useStarterClaim'
import { ARC_CHAIN_ID, CARDS_ADDRESS, cardsAbi } from '@/lib/contract'

const dismissKey=(a:string)=>`tavernfc.team-popup-dismissed.${a.toLowerCase()}`

export function TeamIdentity(){
 const {address,chainId,isConnected}=useAccount(); const {switchChainAsync}=useSwitchChain()
 const {writeContractAsync,data:hash,reset}=useWriteContract(); const receipt=useWaitForTransactionReceipt({hash,chainId:ARC_CHAIN_ID})
 const [name,setName]=useState(''); const [logoId,setLogoId]=useState(0); const [error,setError]=useState<string>(); const [busy,setBusy]=useState(false)
 const [open,setOpen]=useState(false); const handled=useRef<string>()
 const enabled=isConnected&&!!address&&!!CARDS_ADDRESS
 const teamQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'teamOf',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const team=teamQ.data?{name:teamQ.data[0],logoId:teamQ.data[1],exists:teamQ.data[2]}:undefined
 const validName=/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(name)&&name.length>=3&&name.length<=20

 // Popup appears after connect when this wallet has no team yet.
 // Dismissing hides it for this browser session only; the header reminder
 // chip reopens it, and a fresh session/reconnect shows it again.
 useEffect(()=>{
   if(!enabled||!address||teamQ.isLoading||team===undefined)return
   if(team.exists){setOpen(false);return}
   if(!sessionStorage.getItem(dismissKey(address)))setOpen(true)
 },[enabled,address,teamQ.isLoading,team?.exists]) // eslint-disable-line react-hooks/exhaustive-deps

 useEffect(()=>{
   if(!receipt.isSuccess||!hash||handled.current===hash)return; handled.current=hash
   void teamQ.refetch().then(()=>{setBusy(false);setOpen(false);reset()})
 },[receipt.isSuccess,hash]) // eslint-disable-line react-hooks/exhaustive-deps

 if(!enabled||!address)return null
 const dismiss=()=>{sessionStorage.setItem(dismissKey(address),'1');setOpen(false)}
 async function create(){
   setError(undefined);setBusy(true)
   try{
     if(chainId!==ARC_CHAIN_ID)await switchChainAsync({chainId:ARC_CHAIN_ID})
     await writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'createTeam',args:[name,logoId],chainId:ARC_CHAIN_ID})
   }catch(e){setBusy(false);const t=friendlyError(e);if(!t.startsWith('Transaction cancelled'))setError(t)}
 }
 return <>
  {team?.exists
   ?<span className="flex min-h-[44px] max-w-[150px] items-center gap-2 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1" title={team.name}>
      <TeamLogo logoId={team.logoId} size={30}/>
      <span className="truncate font-display text-[13px] font-extrabold text-gold-hi">{team.name}</span>
    </span>
   :team&&<button type="button" onClick={()=>setOpen(true)} className="btn-ghost flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-gold-hi">
      <Plus size={14}/> Create team
    </button>}
  {open&&team&&!team.exists&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Create your Tavern team">
   <div className="panel max-h-[92dvh] w-full max-w-md overflow-y-auto p-5 sm:p-6">
    <div className="flex items-start justify-between gap-3">
     <h2 className="font-display text-xl font-extrabold text-cream">Create your Tavern Team</h2>
     <button type="button" aria-label="Later" onClick={dismiss} className="rounded-lg p-2 text-parchment/70 hover:text-cream"><X size={20}/></button>
    </div>
    <p className="mt-2 text-sm text-parchment/75">One team per wallet, saved onchain. Name 3–20 characters, letters, numbers and single spaces only. No symbols. Unique — first come, first served.</p>
    <input value={name} onChange={e=>setName(e.target.value)} maxLength={20} placeholder="Bandit FC" autoFocus className="mt-4 w-full rounded-xl border border-gold/30 bg-black/50 px-4 py-3 text-cream outline-none"/>
    <div className="mt-1 text-right text-xs text-parchment/50">{name.length}/20</div>
    <div className="mt-2 flex flex-wrap gap-3">{TEAM_LOGOS.map((l,i)=><button key={l.name} type="button" title={l.name} aria-pressed={logoId===i} onClick={()=>setLogoId(i)} className={`rounded-2xl p-1 ${logoId===i?'ring-2 ring-gold-hi':'opacity-70'}`}><TeamLogo logoId={i}/></button>)}</div>
    {error&&<div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
    <button disabled={!validName||busy} className="btn-gold mt-5 min-h-[52px] w-full rounded-xl px-8" onClick={()=>void create()}>{busy?<Spinner className="h-5 w-5"/>:'CREATE TEAM'}</button>
    <button type="button" onClick={dismiss} className="mt-2 min-h-[44px] w-full text-sm text-parchment/65 hover:text-cream">Later — remind me</button>
   </div>
  </div>}
 </>
}
