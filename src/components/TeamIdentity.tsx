import { Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { keccak256, toBytes, zeroAddress } from 'viem'
import { useAccount, useReadContract, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { TEAM_LOGOS, TeamLogo } from '@/components/TeamLogo'
import { ErrorNote, Spinner } from '@/components/ui/bits'
import { friendlyError } from '@/hooks/useStarterClaim'
import { ARC_CHAIN_ID, CARDS_ADDRESS, LEGACY_CARDS_ADDRESS, cardsAbi } from '@/lib/contract'
import { isValidTeamName, normalizeTeamName } from '@/lib/teamName'

const dismissKey=(a:string)=>`tavernfc.team-popup-dismissed.${a.toLowerCase()}`

function teamError(e:unknown):string{
 const m=(e instanceof Error?e.message:String(e)).toLowerCase()
 if(m.includes('teamnametaken'))return 'That team name is already taken. Pick another name.'
 if(m.includes('teamalreadycreated'))return 'This wallet already has a team onchain.'
 if(m.includes('invalidteamname'))return 'Name must be 3–20 letters, numbers and single spaces. No symbols.'
 if(m.includes('invalidlogo'))return 'Pick a logo, then try again.'
 return friendlyError(e)
}

export function TeamIdentity(){
 const {address,chainId,isConnected}=useAccount(); const {switchChainAsync}=useSwitchChain()
 const {writeContractAsync,data:hash,reset}=useWriteContract(); const receipt=useWaitForTransactionReceipt({hash,chainId:ARC_CHAIN_ID})
 const [name,setName]=useState(''); const [logoId,setLogoId]=useState(0); const [error,setError]=useState<string>(); const [busy,setBusy]=useState(false)
 const [open,setOpen]=useState(false); const handled=useRef<string>(); const attempt=useRef(0)
 const [txPhase,setTxPhase]=useState<'wallet'|'confirming'>(); const [txTimedOut,setTxTimedOut]=useState(false); const [busyKey,setBusyKey]=useState(0)
 const enabled=isConnected&&!!address&&!!CARDS_ADDRESS
 const teamQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'teamOf',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled}})
 const team=teamQ.data?{name:teamQ.data[0],logoId:teamQ.data[1],exists:teamQ.data[2]}:undefined
 // v6 is a fresh contract (no proxy/migration), so a v5 team's name/logo do
 // not carry over. Detect it read-only and offer restoring the same identity.
 const legacyQ=useReadContract({address:LEGACY_CARDS_ADDRESS,abi:cardsAbi,functionName:'teamOf',args:address?[address]:undefined,chainId:ARC_CHAIN_ID,query:{enabled:enabled&&team!==undefined&&!team.exists}})
 const legacyTeam=legacyQ.data?.[2]?{name:legacyQ.data[0],logoId:legacyQ.data[1]}:undefined
 const prefilled=useRef<string>()
 useEffect(()=>{if(!legacyTeam||!address||prefilled.current===address)return;prefilled.current=address;setName(legacyTeam.name);setLogoId(legacyTeam.logoId)},[legacyTeam,address]) // eslint-disable-line react-hooks/exhaustive-deps
 const cleanName=useMemo(()=>normalizeTeamName(name),[name])
 const validName=isValidTeamName(cleanName)
 // Live availability check against the same lowercase hash the contract uses.
 const nameHash=useMemo(()=>validName?keccak256(toBytes(cleanName.toLowerCase())):undefined,[cleanName,validName])
 const ownerQ=useReadContract({address:CARDS_ADDRESS,abi:cardsAbi,functionName:'teamNameOwner',args:nameHash?[nameHash]:undefined,chainId:ARC_CHAIN_ID,query:{enabled:enabled&&!!nameHash&&open}})
 const nameTaken=!!ownerQ.data&&ownerQ.data!==zeroAddress&&ownerQ.data.toLowerCase()!==address?.toLowerCase()
 const checkingName=validName&&!ownerQ.isError&&(ownerQ.isLoading||ownerQ.isFetching)
 const canCreate=validName&&!nameTaken&&!checkingName&&!busy

 // Popup appears after connect when this wallet has no team yet.
 // Dismissing hides it for this browser session only; the header reminder
 // chip reopens it, and a fresh session/reconnect shows it again.
 useEffect(()=>{
   if(!enabled||!address||teamQ.isLoading||team===undefined)return
   if(team.exists){setOpen(false);return}
   if(!sessionStorage.getItem(dismissKey(address)))setOpen(true)
 },[enabled,address,teamQ.isLoading,team?.exists]) // eslint-disable-line react-hooks/exhaustive-deps

 useEffect(()=>{
   if(!hash||handled.current===hash)return
   if(receipt.isError){handled.current=hash;void (async()=>{await Promise.resolve();setBusy(false);setTxPhase(undefined);setTxTimedOut(true);setError('Could not confirm the transaction (network/RPC error). Tap Check status — if your team landed, this popup closes.')})();return}
   if(!receipt.isSuccess)return; handled.current=hash
   void (async()=>{
     if(receipt.data?.status==='reverted'){setBusy(false);setTxPhase(undefined);setTxTimedOut(true);setError('Create team reverted onchain (name may have just been taken). Check status, then try another name if needed.');await teamQ.refetch();return}
     await teamQ.refetch();setBusy(false);setTxPhase(undefined);setTxTimedOut(false);setOpen(false);reset()
   })()
 },[receipt.isSuccess,receipt.isError,hash]) // eslint-disable-line react-hooks/exhaustive-deps

 // Watchdog: hung wallet prompt / receipt must not trap CREATING… forever.
 useEffect(()=>{
   if(!busy||!txPhase)return
   const t=setTimeout(()=>{attempt.current+=1;setBusy(false);setTxPhase(undefined);setTxTimedOut(true)
     setError(txPhase==='confirming'?'Confirmation is taking unusually long. Your team may still land — tap Check status before retrying.':'Wallet took too long to respond. Tap Check status, then try again.')
     if(txPhase==='wallet')reset(); void teamQ.refetch()},txPhase==='confirming'?120_000:90_000)
   return()=>clearTimeout(t)
 },[busyKey,txPhase]) // eslint-disable-line react-hooks/exhaustive-deps
 const checkStatus=async()=>{setError(undefined);const r=await teamQ.refetch();if(r.data?.[2]){setTxTimedOut(false);setOpen(false)}else setTxTimedOut(false)}

 if(!enabled||!address)return null
 const dismiss=()=>{sessionStorage.setItem(dismissKey(address),'1');setOpen(false)}
 async function create(){
   if(!canCreate)return
   const myAttempt=++attempt.current
   setError(undefined);setTxTimedOut(false);setBusy(true);setTxPhase('wallet');setBusyKey(k=>k+1)
   try{
     if(chainId!==ARC_CHAIN_ID)await switchChainAsync({chainId:ARC_CHAIN_ID})
     await writeContractAsync({address:CARDS_ADDRESS!,abi:cardsAbi,functionName:'createTeam',args:[cleanName,logoId],chainId:ARC_CHAIN_ID})
     if(attempt.current!==myAttempt)return
     setTxPhase('confirming')
   }catch(e){if(attempt.current!==myAttempt)return;setBusy(false);setTxPhase(undefined);const t=teamError(e);if(!t.startsWith('Transaction cancelled'))setError(t)}
 }
 const status=busy
   ?(txPhase==='wallet'?'Confirm in your wallet…':'Confirming on Arc Testnet…')
   :name.length===0?'Type a team name to enable the button.'
   :!validName?'Use 3–20 letters, numbers and single spaces. No symbols.'
   :checkingName?'Checking if the name is free…'
   :nameTaken?'That name is already taken. Pick another.'
   :ownerQ.isError?'Could not check the name (network). You can still try — the contract will reject a taken name.'
   :chainId!==ARC_CHAIN_ID?'Name is free. Creating will switch you to Arc Testnet first.'
   :'Name is free — ready to create.'
 return <>
  {/* Team name lives on the wallet button itself (LazyConnectKit); this
      component only owns the create-team popup + reminder chip. */}
  {!team?.exists&&team&&<button type="button" onClick={()=>setOpen(true)} className="btn-ghost flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-bold text-gold-hi sm:px-2.5 sm:text-xs">
      <Plus size={14}/> Create team
    </button>}
  {open&&team&&!team.exists&&<div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/80 p-2 [touch-action:pan-y] sm:p-4" role="dialog" aria-modal="true" aria-label="Create your Tavern team">
   <div className="panel mx-auto my-2 flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden p-4 [content-visibility:visible] sm:my-6 sm:max-h-[calc(100dvh-3rem)] sm:p-6">
    <div className="flex shrink-0 items-start justify-between gap-3">
     <h2 className="font-display text-lg font-extrabold text-cream sm:text-xl">Create your Tavern Team</h2>
     <button type="button" aria-label="Later" onClick={dismiss} className="-mr-1 -mt-1 rounded-lg p-2 text-parchment/70 hover:text-cream"><X size={20}/></button>
    </div>
    <div className="min-h-0 overflow-y-auto overscroll-contain pr-0.5 [touch-action:pan-y]">
     <p className="mt-1 text-[13px] leading-snug text-parchment/75 sm:text-sm">One team per wallet, saved onchain. Name 3–20 characters, letters, numbers and single spaces only. No symbols. Unique.</p>
     {legacyTeam&&<p className="mt-2 rounded-xl border border-gold/40 bg-gold/10 p-3 text-[13px] leading-snug text-cream">Contract upgraded to v6 — your old team <b>{legacyTeam.name}</b> was found on v5 and prefilled below. One tap restores the same name + logo here; then claim the starter pack again. Old points/record stay on v5 (testnet, no value).</p>}
     <input value={name} onChange={e=>{setName(e.target.value);setError(undefined)}} maxLength={24} placeholder="Bandit FC" autoComplete="off" className="mt-3 min-h-[48px] w-full rounded-xl border border-gold/30 bg-black/50 px-4 py-2.5 text-base text-cream outline-none"/>
     <div className="mt-1 text-right text-xs text-parchment/50">{cleanName.length}/20</div>
     <div className="mt-1 grid grid-cols-4 justify-items-center gap-2">{TEAM_LOGOS.map((l,i)=><button key={l.name} type="button" title={l.name} aria-label={l.name} aria-pressed={logoId===i} onClick={()=>setLogoId(i)} className={`min-h-[52px] min-w-[52px] rounded-2xl p-1 ${logoId===i?'ring-2 ring-gold-hi':'opacity-70'}`}><TeamLogo logoId={i} size={44}/></button>)}</div>
     {error&&<div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
    </div>
    <div className="shrink-0 pt-3">
     <p aria-live="polite" className={`mb-2 text-center text-[13px] leading-snug ${nameTaken||(!validName&&name.length>0)?'text-red-300':'text-parchment/70'}`}>{status}</p>
     <button disabled={!canCreate} className="btn-gold flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-8" onClick={()=>void create()}>{busy?<><Spinner className="h-5 w-5"/> {txPhase==='wallet'?'CONFIRM IN WALLET…':'CREATING…'}</>:txTimedOut?'RETRY CREATE TEAM':legacyTeam?'RESTORE MY TEAM':'CREATE TEAM'}</button>
     {txTimedOut&&!busy&&<button type="button" className="btn-ghost mt-2 min-h-[44px] w-full rounded-xl px-8 text-sm" onClick={()=>void checkStatus()}>CHECK STATUS FIRST</button>}
     <button type="button" onClick={dismiss} className="mt-1 min-h-[42px] w-full text-sm text-parchment/65 hover:text-cream">Later — remind me</button>
    </div>
   </div>
  </div>}
 </>
}
