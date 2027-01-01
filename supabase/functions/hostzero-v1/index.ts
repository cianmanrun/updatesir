import bs58 from "npm:bs58@6.0.0"
const base=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
const origins=['https://cianmanrun.github.io','https://iamhostzero.run','https://guestinside.xyz','http://127.0.0.1:46833','http://localhost:8080','http://127.0.0.1:8080']
const pub=base+'/storage/v1/object/public/hostzero-art/'
const project='HostZero', encoder=new TextEncoder()
const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
const programs=['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
const urls=[Deno.env.get("HOSTZERO_SOLANA_RPC"),'https://api.mainnet-beta.solana.com','https://solana-rpc.publicnode.com'].filter(Boolean) as string[]
class Rejected extends Error {constructor(msg:string,public status=400){super(msg)}}
function check(ok:unknown,msg='Invalid request',status=400){if(!ok)throw new Rejected(msg,status)}
function valid(s:any,n=32){return typeof s==='string'&&s.length<=90&&/^[1-9A-HJ-NP-Za-km-z]+$/.test(s)&&bs58.decode(s).length===n}
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
async function internal(path:string,method='GET',data?:any,type='application/json'){
 const r=await fetch(base+path,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':type,Prefer:'return=representation'},body:data?(type==='application/json'?JSON.stringify(data):data):undefined,signal:AbortSignal.timeout(8000)})
 if(!r.ok){
  if(r.status===409||r.status===400&&path.startsWith('/storage/')&&/Duplicate|already exists/i.test(await r.text()))throw new Rejected('Already recorded. Refresh the campaign.',409)
  throw new Rejected('Storage unavailable. Retry shortly.',503)
 }
 const content=await r.text();return content?JSON.parse(content):null
}
const db='/rest/v1/hz_receipts'
const find=async(query:string)=>(await internal(db+'?'+query+'&limit=1'))[0]
async function rpc(method:string,params:any[]){
 let error=''
 for(const url of urls)try{
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(4800)})
  const d=await response.json()
  if(response.ok&&Object.hasOwn(d,'result'))return d.result
  if(d.error)error=String(d.error.message).slice(0,145)
 }catch{}
 throw new Rejected('Solana RPC unavailable. '+error,503)
}
async function account(mint:string){
 const v=(await rpc('getAccountInfo',[mint,{encoding:'jsonParsed',commitment:'finalized'}])).value
 check(v&&programs.includes(v.owner)&&v.data?.parsed?.type==='mint'&&v.data.parsed.info.isInitialized,'Expected an initialized Solana mainnet token.')
 return {program:v.owner,decimals:v.data.parsed.info.decimals,supply:v.data.parsed.info.supply}
}
async function gateway({method,params,id}:any){
 const allowed=['getLatestBlockhash','getBlockHeight','getGenesisHash','getBalance','getAccountInfo','getMultipleAccounts','getFeeForMessage','simulateTransaction','getSignatureStatuses','getMinimumBalanceForRentExemption']
 check(allowed.includes(method)&&Array.isArray(params)&&params.length<=3&&JSON.stringify(params).length<6000,'Unsupported RPC call')
 if(method==='getMultipleAccounts')check(Array.isArray(params[0])&&params[0].length<=10)
 if(method==='getSignatureStatuses')check(Array.isArray(params[0])&&params[0].length<=5)
 if(method==='simulateTransaction')check(!params[1]?.accounts||params[1].accounts.addresses?.length===1)
 const result=await rpc(method,params)
 check(JSON.stringify(result).length<400000,'RPC response too large')
 return {jsonrpc:'2.0',id,result}
}
function clean(d:any){
 const name=d.name?.trim(),symbol=d.symbol?.trim().toUpperCase()
 check(typeof name==='string'&&name&&encoder.encode(name).length<=32&&/^[A-Z0-9]{1,10}$/.test(symbol||''),'Check name and ticker.')
 const meta:any={name,symbol,description:String(d.description||'').slice(0,500)}
 for(const [field,k] of [['X','twitter'],['Telegram','telegram'],['website','website']]){
  if(!d[field])continue
  check(typeof d[field]==='string'&&d[field].length<256&&/^https:\/\/[^\s]+$/.test(d[field]),'Invalid link')
  meta[k]=d[field]
 }
 return meta
}
async function upload({data,wallet,proof,stamp}:any){
 check(valid(wallet)&&valid(proof,64)&&Number.isSafeInteger(stamp)&&Math.abs(Date.now()-stamp)<300000,'Refresh the upload signature.')
 const digest=await hash(JSON.stringify(data)),meta=clean(data)
 const message='HostZero | publish public token metadata\nWallet: '+wallet+'\nName: '+meta.name+' ('+meta.symbol+')\nSHA256: '+digest+'\nTime: '+stamp
 const pk=await crypto.subtle.importKey('raw',bs58.decode(wallet),{name:'Ed25519'},false,['verify'])
 check(await crypto.subtle.verify('Ed25519',pk,bs58.decode(proof),encoder.encode(message)),'Invalid wallet signature.',403)
 check(await internal('/rest/v1/rpc/hz_throttle','POST',{bucket:'upload:'+wallet,seconds:3600,ceiling:6}),'Upload limit reached.',429)
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data.image)
 check(match,'Select PNG, JPEG or WebP artwork.')
 const bytes=Uint8Array.from(atob(match![2]),c=>c.charCodeAt(0))
 const validImage=match![1]==='png'?[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n):match![1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:String.fromCharCode(...bytes.slice(8,12))==='WEBP'
 check(bytes.length>=32&&bytes.length<=1048576&&validImage,'Invalid artwork.')
 const folder=(await hash(wallet+':'+digest)).slice(0,40)+'/',path='/storage/v1/object/hostzero-art/'+folder
 const image='image.'+match![1]
 meta.image=pub+folder+image;meta.hostzero_creator=wallet
 meta.hostzero={audience:String(data.audience||'').slice(0,480),priority:String(data.priority||'').slice(0,70),distribution:Math.min(100,Math.max(0,Number(data.distribution)||0))}
 for(const [file,body,mime] of [[image,bytes,'image/'+match![1]],['token.json',meta,'application/json']] as const){
  try{await internal(path+file,'POST',body,mime)}catch(e){if(!(e instanceof Rejected&&e.status===409))throw e}
 }
 return {uri:pub+folder+'token.json'}
}
async function holders(wallet?:string){
 const [config]=await internal('/rest/v1/hostzero_public_v1?channel=eq.official&select=mint')
 const mint=config?.mint
 check(valid(mint),'The official mint has not been published.')
 if(wallet){
  check(valid(wallet))
  const a=await rpc('getTokenAccountsByOwner',[wallet,{mint},{encoding:'jsonParsed',commitment:'finalized'}])
  return {mint,slot:a.context.slot,wallet,accounts:a.value.map((v:any)=>({address:v.pubkey,amount:v.account.data.parsed.info.tokenAmount.uiAmountString}))}
 }
 const cached=(await internal('/rest/v1/hz_snapshots?mint=eq.'+mint+'&order=slot.desc&limit=72'))
 if(cached[0]&&Date.now()-Date.parse(cached[0].created_at)<60000)return {mint,history:cached}
 const info=await account(mint)
 const largest=await rpc('getTokenLargestAccounts',[mint,{commitment:'finalized'}])
 const addrs=largest.value.map((a:any)=>a.address)
 if(!addrs.length)return {mint,history:cached}
 const accounts=await rpc('getMultipleAccounts',[addrs,{encoding:'jsonParsed',commitment:'finalized'}])
 const rows=accounts.value.flatMap((r:any,i:number)=>{
  const v=r?.data?.parsed?.info
  return v?.mint===mint&&Number(v.tokenAmount.amount)>0?[{wallet:v.owner,account:addrs[i],balance:v.tokenAmount.uiAmountString,share:info.supply!=='0'?Number(v.tokenAmount.amount)*100/Number(info.supply):null}]:[]
 })
 const snapshot={mint,rows,slot:accounts.context.slot,created_at:new Date().toISOString()}
 try{await internal('/rest/v1/hz_snapshots','POST',snapshot)}catch(e){if(!(e instanceof Rejected&&e.status===409))throw e}
 return {mint,history:[snapshot,...cached].slice(0,72)}
}
async function follow({delivery,purchase}:any){
 check(typeof delivery==='string'&&valid(delivery.split(':')[0],64)&&/^[1-9A-HJ-NP-Za-km-z]+(:[0-3])?$/.test(delivery)&&(!purchase||valid(purchase,64)))
 const prev=(await internal('/rest/v1/hz_followup?delivery=eq.'+delivery))[0]
 if(prev&&(!purchase||prev.purchase)&&Date.now()-Date.parse(prev.observed_at)<60000)return prev
 const first=await find('signature=eq.'+delivery+'&kind=eq.delivery')
 check(first,'Unknown delivery')
 const wallet=first.recipient,mint=first.mint
 let verified=null,when=null
 if(purchase&&!prev?.purchase){
  const tx=await rpc('getTransaction',[purchase,{encoding:'jsonParsed',maxSupportedTransactionVersion:1,commitment:'finalized'}])
  check(tx?.meta?.err===null&&tx.slot>first.slot&&tx.blockTime>Date.parse(first.block_time)/1000&&tx.transaction.signatures[0]===purchase,'Not a later successful transaction')
  const {accountKeys:keys,instructions}=tx.transaction.message
  const i=keys.findIndex((x:any)=>x.pubkey===wallet&&x.signer)
  const delta=(kind:string)=>tx.meta[kind+'TokenBalances'].filter((t:any)=>t.owner===wallet&&t.mint===mint).reduce((v:bigint,t:any)=>v+BigInt(t.uiTokenAmount.amount),0n)
  const calls=[...instructions,...(tx.meta.innerInstructions||[]).flatMap((t:any)=>t.instructions)]
  const matches=calls.some((x:any)=>{
   if(!x.data||!x.accounts?.includes(wallet)||!x.accounts?.includes(mint)||![pump,'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA'].includes(x.programId))return false
   const op=Array.from(bs58.decode(x.data).slice(0,8),b=>b.toString(16).padStart(2,'0')).join('')
   return ['66063d1201daebea','38fc74089edfcd5f','b817ee6167c5d33d','c2ab1c46684d5b2f','c62e1552b4d9e870'].includes(op)
  })
  check(i>=0&&matches&&delta('post')>delta('pre')&&tx.meta.preBalances[i]-tx.meta.postBalances[i]>(i===0?tx.meta.fee:0),'No qualifying SOL purchase found.')
  verified=purchase;when=new Date(tx.blockTime*1000).toISOString()
 }
 const bal=await rpc('getTokenAccountsByOwner',[wallet,{mint},{encoding:'jsonParsed',commitment:'finalized',minContextSlot:first.slot}])
 const sum=bal.value.reduce((n:bigint,r:any)=>n+BigInt(r.account.data.parsed.info.tokenAmount.amount),0n)
 await internal('/rest/v1/rpc/hz_follow_write','POST',{delivery_id:delivery,observed_slot:bal.context.slot,observed_balance:sum.toString(),purchase_id:verified,tx_time:when})
 return (await internal('/rest/v1/hz_followup?delivery=eq.'+delivery))[0]
}
const dispatcher='Xo1rnEWc3QUXxDqEwPLJNYja4dEqBEc7V8ZZ6yyz2KE'
async function operatorReport({report,proof}:any){
 check(report&&valid(report.mint)&&valid(report.campaign,64)&&valid(proof,64)&&Number.isSafeInteger(report.stamp)&&Math.abs(Date.now()-report.stamp)<180000&&JSON.stringify(report).length<3000)
 const pk=await crypto.subtle.importKey('raw',bs58.decode(dispatcher),{name:'Ed25519'},false,['verify'])
 check(await crypto.subtle.verify('Ed25519',pk,bs58.decode(proof),encoder.encode('HostZero:status:v1:'+JSON.stringify(report))),'Invalid operator signature',403)
 return {saved:await internal('/rest/v1/rpc/hz_report','POST',{report_body:report,proof_sig:proof})}
}
async function record({signature,kind,mint,campaign,parent,recipient,recipients,plan}:any){
 check(valid(signature,64)&&valid(mint)&&['launch','campaign','join','delivery'].includes(kind))
 const batch=recipients!==undefined
 if(batch)check(kind==='delivery'&&Array.isArray(recipients)&&recipients.length>=2&&recipients.length<=4&&new Set(recipients).size===recipients.length&&recipients.every((w:any)=>valid(w)),'Invalid recipients')
 const prior=await find('signature=eq.'+signature+(batch?':0':''))
 if(prior){
  check(prior.mint===mint&&prior.kind===kind&&(!campaign||campaign===prior.campaign)&&(!batch||prior.metadata.batch===await hash(JSON.stringify(recipients))),'Receipt mismatch')
  return prior
 }
 const tx=await rpc('getTransaction',[signature,{encoding:'jsonParsed',maxSupportedTransactionVersion:1,commitment:'finalized'}])
 check(tx?.meta&&tx.blockTime,'Waiting for mainnet finality',202)
 check(tx.meta.err===null&&tx.transaction.signatures[0]===signature,'Transaction was unsuccessful.')
 const {accountKeys:keys,instructions:ix}=tx.transaction.message
 const signer=keys[0].pubkey
 check(keys[0].signer&&valid(signer))
 const row:any={signature,kind,mint,signer,slot:tx.slot,block_time:new Date(tx.blockTime*1000).toISOString(),generation:0,metadata:{},campaign:signature}
 const memo=(text:string)=>check(ix.some((i:any)=>i.programId==='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'&&i.parsed==='HostZero:v1:'+text),'HostZero memo mismatch')
 if(kind==='launch'){
  const create=ix.find((i:any)=>i.programId===pump&&i.accounts?.[0]===mint&&i.accounts[5]===signer&&i.data)
  check(create&&keys.some((k:any)=>k.pubkey===mint&&k.signer),'Pump mint or signer mismatch')
  const b=bs58.decode(create.data),view=new DataView(b.buffer,b.byteOffset,b.length)
  check([214,144,76,236,95,139,49,180].every((v,i)=>b[i]===v),'Expected Pump create v2')
  let pos=8
  const read=()=>{const n=view.getUint32(pos,true);pos+=4;check(pos+n<=b.length);pos+=n;return new TextDecoder().decode(b.slice(pos-n,pos))}
  const name=read(),symbol=read(),uri=read()
  check(uri.startsWith(pub)&&/^[a-f0-9]{40}\/token\.json$/.test(uri.slice(pub.length))&&bs58.encode(b.slice(pos,pos+32))===signer,'Metadata or creator mismatch')
  const r=await fetch(uri,{redirect:'error',signal:AbortSignal.timeout(6000)})
  check(r.ok,'Metadata temporarily unavailable',503)
  const d=await r.json()
  check(d.name===name&&d.symbol===symbol&&d.image?.startsWith(uri.slice(0,-10))&&d.hostzero_creator===signer,'Metadata does not match creation.')
  row.metadata={name,symbol,uri,image:d.image,...d.hostzero}
 }else if(kind==='campaign'){
  check(JSON.stringify(plan||{}).length<2000&&plan?.name===mint&&typeof plan.audience==='string'&&plan.audience.length<=480,'Invalid campaign plan')
  for(const k of ['sol','share','unit','rate'])check(typeof plan[k]==='string'&&/^\d+(\.\d{1,9})?$/.test(plan[k])&&+plan[k]<=(['rate','share'].includes(k)?100:100000),'Check campaign inputs')
  check(+plan.unit>0)
  memo('campaign:'+mint+':'+await hash(JSON.stringify(plan)))
  await account(mint)
  row.metadata={name:mint.slice(0,5)+'…'+mint.slice(-4),symbol:'SPL',audience:plan.audience,budget:plan.sol,unit:plan.unit,rate:plan.rate,share:plan.share,attribution:plan.attribution==='accepted invitations'?'accepted invitations':'activity signals'}
 }else{
  check(valid(campaign,64))
  const root=await find('signature=eq.'+campaign)
  check(root&&root.mint===mint&&['launch','campaign'].includes(root.kind)&&root.slot<=tx.slot,'Unknown campaign')
  row.campaign=campaign
  if(kind==='join'){
   check(valid(parent)&&parent!==signer&&root.signer!==signer,'Use an invitation from another wallet.')
   memo('join:'+campaign+':'+parent)
   const accepted=parent===root.signer?root:await find('campaign=eq.'+campaign+'&kind=eq.join&signer=eq.'+parent)
   check(accepted&&accepted.slot<=tx.slot,'Inviter not registered')
   row.parent=parent;row.generation=accepted.generation+1
  }else{
   const targets:string[]=batch?recipients:[recipient]
   const automatic=root.kind==='campaign'&&root.metadata?.external===true
   if(automatic){
    check(!batch&&valid(recipient)&&recipient!==root.signer,'Expected a single eligible wallet')
    const [activation]=await internal('/rest/v1/hz_activation?channel=eq.official&phase=eq.active&mint=eq.'+mint)
    check(activation?.signature===campaign,'Inactive official campaign')
   }
   check(signer===(automatic?dispatcher:root.signer)&&targets.every(w=>valid(w)&&w!==signer),'Invalid root or recipient')
   const digest=batch?await hash(JSON.stringify(targets)):null
   memo(batch?'batch:'+campaign+':'+digest:'delivery:'+campaign+':'+recipient)
   const rows=await Promise.all(targets.map(async(w,index)=>{
    const opt=await find('campaign=eq.'+campaign+'&kind=eq.join&signer=eq.'+w)
    check(opt&&opt.slot<=tx.slot,'Recipient has not joined this campaign.')
    const balances=(kind:string)=>(tx.meta[kind+'TokenBalances']||[]).filter((t:any)=>t.mint===mint&&t.owner===w)
    const post=balances('post')
    const transfer=ix.find((i:any)=>programs.includes(i.programId)&&i.parsed?.type==='transferChecked'&&i.parsed.info.authority===signer&&i.parsed.info.mint===mint&&post.some((t:any)=>keys[t.accountIndex]?.pubkey===i.parsed.info.destination))
    check(transfer,'Missing checked token transfer.')
    const sum=(b:any[])=>b.reduce((s:bigint,t:any)=>s+BigInt(t.uiTokenAmount.amount),0n)
    const change=sum(post)-sum(balances('pre'))
    check(change>0n,'No verified increase.')
    if(automatic){
     const units=transfer.parsed.info.tokenAmount
     check(units.decimals===6&&units.amount==='1000000'&&change===1000000n,'Expected one complete token')
    }
    const fee=Math.floor(tx.meta.fee/targets.length)+(index<tx.meta.fee%targets.length?1:0)
    return {...row,signature:batch?signature+':'+index:signature,recipient:w,generation:opt.generation,parent:opt.parent,
     metadata:{destination:transfer.parsed.info.destination,raw:change.toString(),decimals:transfer.parsed.info.tokenAmount.decimals,acceptance:opt.signature,fee,...(batch?{batch:digest,transaction:signature}:{})}}
   }))
   return (await internal(db,'POST',batch?rows:rows[0]))[0]
  }
 }
 return (await internal(db,'POST',row))[0]
}
// The scheduler can read and reconcile confirmed activity, never sign transactions.
async function reconcile(delivery:string){
 const taskPath='/rest/v1/hz_tasks?delivery=eq.'+delivery
 const [task]=await internal(taskPath)
 const receipt=await find('signature=eq.'+delivery+'&kind=eq.delivery')
 check(receipt&&task,'Missing worker record')
 let obs=await follow({delivery})
 const target=receipt.metadata.destination
 const cursor:any={}
 if(!obs.purchase&&valid(target)){
  const page=await rpc('getSignaturesForAddress',[target,{
   commitment:'finalized',limit:4,until:task.checkpoint||delivery.split(':')[0],...(task.page_before?{before:task.page_before}:{})
  }])
  for(const entry of page){
   if(entry.err||entry.slot<=receipt.slot)continue
   try{
    obs=await follow({delivery,purchase:entry.signature})
    if(obs.purchase)break
   }catch(e){
    if(!(e instanceof Rejected&&e.status===400))throw e
   }
  }
  const head=task.page_head||page[0]?.signature||task.checkpoint
  if(page.length===4&&!obs.purchase){
   cursor.page_before=page.at(-1).signature;cursor.page_head=head
  }else Object.assign(cursor,{page_before:null,page_head:null,checkpoint:head})
 }
 const age=Date.now()-Date.parse(receipt.block_time)
 const delay=cursor.page_before?60000:age>7*86400000?86400000:age>86400000?3600000:300000
 await internal(taskPath,'PATCH',{...cursor,due_at:new Date(Date.now()+delay).toISOString(),scanned_at:new Date().toISOString(),last_error:null})
}
async function worker(ticket:string){
 check(typeof ticket==='string'&&/^[a-f0-9-]{36}$/.test(ticket),'Invalid worker ticket',403)
 const rows=await internal('/rest/v1/rpc/hz_take','POST',{ticket})
 const results=await Promise.allSettled(rows.map(async({delivery}:any)=>{
  try{await reconcile(delivery)}
  catch(e){
   await internal('/rest/v1/hz_tasks?delivery=eq.'+delivery,'PATCH',{last_error:'Read failed. Retrying.'})
   throw e
  }
 }))
 return {checked:results.length,failed:results.filter(r=>r.status==='rejected').length}
}
// Verify Pump's creating user, independently of fee payer and reward recipient.
function creation(tx:any,mint:string,signature:string){
 if(tx?.meta?.err!==null||!tx.blockTime||tx.transaction.signatures[0]!==signature)return
 const msg=tx.transaction.message
 for(const i of [...msg.instructions,...(tx.meta.innerInstructions||[]).flatMap((g:any)=>g.instructions)]){
  if(i.programId!==pump||i.accounts?.[0]!==mint||!i.data)continue
  const bytes=bs58.decode(i.data),op=Array.from(bytes.slice(0,8)).join(',')
  const n=op==='214,144,76,236,95,139,49,180'?5:op==='24,30,200,40,5,28,7,119'?7:0
  if(!n)continue
  const signer=i.accounts[n],curve=i.accounts[2]
  if(!valid(signer)||!valid(curve)||!msg.accountKeys.some((a:any)=>a.pubkey===signer&&a.signer))continue
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let pos=8
  function read(){
   const length=view.getUint32(pos,true);pos+=4
   check(length<=512&&pos+length<=bytes.length)
   pos+=length;return new TextDecoder().decode(bytes.slice(pos-length,pos)).replace(/\0/g,'')
  }
  const name=read(),symbol=read();read() // never fetch external metadata
  const creator=pos+32<=bytes.length?bs58.encode(bytes.slice(pos,pos+32)):null
  return {signature,signer,slot:tx.slot,block_time:new Date(tx.blockTime*1000).toISOString(),
   metadata:{name,symbol,curve,creator,version:n===5?'create_v2':'create',attribution:'accepted invitations'}}
 }
}
async function discover(task:any){
 const {mint,cursor_sig}=task
 await account(mint)
 const list=await rpc('getSignaturesForAddress',[mint,{limit:1000,commitment:'finalized',...(cursor_sig?{before:cursor_sig}:{})}])
 if(list.length===1000)return {cursor:list[990].signature,detail:'Reading earlier finalized transactions.'}
 const candidates=list.reverse().filter((x:any)=>!x.err&&valid(x.signature,64)).slice(0,6)
 for(const {signature} of candidates){
  const tx=await rpc('getTransaction',[signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:1}])
  const row=creation(tx,mint,signature)
  if(row)return row
 }
 return {detail:'Waiting for a verified Pump creation. Check the mint if this persists.'}
}
async function activate(ticket:string){
 check(typeof ticket==='string'&&/^[a-f0-9-]{36}$/.test(ticket),'Invalid ticket',403)
 const task=await internal('/rest/v1/rpc/hz_activation_take','POST',{ticket})
 check(task&&valid(task.mint),'Expired activation ticket',403)
 let result:any
 try{result=await discover(task)}catch(e){
  result={detail:e instanceof Rejected&&e.status===400?'Waiting for an initialized token on Solana.':'Mainnet read delayed. Retrying automatically.'}
 }
 const saved=await internal('/rest/v1/rpc/hz_activation_complete','POST',{task,result})
 return {saved,verified:!!result.signature}
}


Deno.serve(async req=>{
 const origin=req.headers.get('origin')||''
 const headers={'Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],'Access-Control-Allow-Headers':'apikey, authorization, content-type, solana-client','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'}
 const respond=(d:any,status=200)=>new Response(JSON.stringify(d),{headers,status})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 try{
  check(!origin||origins.includes(origin),'Unsupported origin',403)
  check(req.method==='POST'&&Number(req.headers.get('content-length'))<1500000)
  const body=await req.text()
  check(body.length<=1500000)
  const input=JSON.parse(body)
  const ip=(req.headers.get('x-forwarded-for')||'').split(',')[0].trim()
  check(await internal('/rest/v1/rpc/hz_throttle','POST',{bucket:'api:'+await hash(ip+new Date().toISOString().slice(0,10)),seconds:60,ceiling:140}),'Too many requests. Retry in one minute.',429)
  if(input.action==='operator')return respond(await operatorReport(input))
  if(input.action==='activate')return respond(await activate(input.ticket))
  if(input.action==='worker')return respond(await worker(input.ticket))
  if(input.jsonrpc==='2.0')return respond(await gateway(input))
  if(input.action==='follow')return respond(await follow(input))
  if(input.action==='holders')return respond(await holders(input.wallet))
  if(input.action==='upload')return respond(await upload(input))
  if(input.action==='record')return respond(await record(input))
  if(input.action==='mint'&&valid(input.mint))return respond(await account(input.mint))
  return respond({error:'Unknown operation'},400)
 }catch(e){
  if(e instanceof Rejected)return respond({error:e.message},e.status)
  return respond({error:'Could not process this request. Check the details and retry.'},400)
 }
})

