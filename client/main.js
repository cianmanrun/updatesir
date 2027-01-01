import {TransactionMessage,VersionedTransaction,PublicKey,Keypair,Transaction,TransactionInstruction,Connection,ComputeBudgetProgram} from '@solana/web3.js'
import {unpackAccount,ASSOCIATED_TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync as ata,TOKEN_PROGRAM_ID,createAssociatedTokenAccountIdempotentInstruction as createATA,createTransferCheckedInstruction as transfer,NATIVE_MINT} from '@solana/spl-token'
import {creatorVaultPda,ammCreatorVaultPda,PUMP_PROGRAM_ID,PUMP_AMM_PROGRAM_ID,PUMP_SDK,OnlinePumpSdk,getBuyTokenAmountFromSolAmount} from '@pump-fun/pump-sdk'
import BN from 'bn.js'
import bs58 from 'bs58'
import {getWallets} from '@wallet-standard/app'
import {Buffer} from 'buffer'
const cfg=window.HOSTZERO,url=cfg.endpoint+'/functions/v1/hostzero-v1'
const headers={apikey:cfg.reader,'Content-Type':'application/json'}
const conn=new Connection(url,{commitment:'confirmed',httpHeaders:headers,disableRetryOnRateLimit:true,fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(18000)})})
const USDC=new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
const memo=new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
const utf=new TextEncoder()
const registry=getWallets()
export const wallets=()=>registry.get().filter(w=>w.features['standard:connect']&&w.features['solana:signAndSendTransaction']&&w.chains.includes('solana:mainnet'))
const ensure=(ok,message)=>{if(!ok)throw Error(message)}
export async function api(payload){
 const r=await fetch(url,{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(24000)})
 const d=await r.json()
 if(!r.ok||d.error){const err=Error(typeof d.error==='string'?d.error:'Service unavailable. Retry.');err.status=r.status;throw err}
 return d
}
let current,account,unsubscribe
export function address(){return account?.address||''}
function validSession(addr){
 ensure(addr&&addr===account?.address&&current.accounts.some(a=>a.address===addr),'Wallet changed. Reconnect and review the transaction.')
}
export async function connect(w){
 const {accounts}=await w.features['standard:connect'].connect()
 const a=accounts.find(a=>a.chains.includes('solana:mainnet'))
 ensure(a,'No Solana mainnet account selected.')
 unsubscribe?.();current=w;account=a
 unsubscribe=w.features['standard:events']?.on('change',e=>{
  if(e.accounts){account=e.accounts.find(x=>x.address===a.address);window.dispatchEvent(new Event('hzwallet'))}
 })
 return address()
}
export async function disconnect(){
 const prev=current;unsubscribe?.();unsubscribe=null;current=account=null
 await prev?.features['standard:disconnect']?.disconnect()
}
const digest=async data=>Buffer.from(await crypto.subtle.digest('SHA-256',utf.encode(JSON.stringify(data)))).toString('hex')
const message=text=>new TransactionInstruction({programId:memo,keys:[],data:Buffer.from('HostZero:v1:'+text)})
export function atomic(v,n){
 const [whole,fraction='']=String(v).split('.')
 ensure(/^\d{1,22}(\.\d+)?$/.test(String(v))&&fraction.length<=n,'Check the amount and decimal places.')
 const result=BigInt(whole+fraction.padEnd(n,'0'))
 ensure(result<=18446744073709551615n,'Amount exceeds the token limit.')
 return result
}
export async function launchInstructions(data,user,mint,uri){
 const usdc=data.pair==='USDC',quoteMint=usdc?USDC:NATIVE_MINT
 const args={name:data.name.trim(),symbol:data.symbol.toUpperCase(),user,mint,creator:user,mayhemMode:false,uri,...(usdc?{quoteMint,quoteTokenProgram:TOKEN_PROGRAM_ID}:{})}
 const units=atomic(data.buy||'0',usdc?6:9)
 if(!units)return [await PUMP_SDK.createV2Instruction(args)]
 const online=new OnlinePumpSdk(conn)
 const [global,feeConfig,quoteControl]=await Promise.all([online.fetchGlobal(),online.fetchFeeConfig(),usdc?online.fetchQuoteControl():null])
 const quoteAmount=new BN(units.toString())
 const amount=getBuyTokenAmountFromSolAmount({global,feeConfig,quoteControl,mintSupply:null,bondingCurve:null,amount:quoteAmount,quoteMint})
 ensure(!amount.isZero(),'Initial order is too small for this pair.')
 return PUMP_SDK.createV2AndBuyV2Instructions({...args,global,amount,quoteAmount,slippage:0})
}
async function upload(data,wallet){
 const feature=current.features['solana:signMessage']
 ensure(feature,'The selected wallet cannot approve metadata. Use a wallet with Solana message signing.')
 ensure(data.image&&utf.encode(data.name.trim()).length<=32,'Select artwork and keep the name within 32 UTF-8 bytes.')
 const stamp=Date.now(),h=await digest(data)
 const message=utf.encode('HostZero | publish public token metadata\nWallet: '+wallet+'\nName: '+data.name.trim()+' ('+data.symbol.toUpperCase()+')\nSHA256: '+h+'\nTime: '+stamp)
 validSession(wallet)
 const [signed]=await feature.signMessage({account,message})
 validSession(wallet)
 return (await api({action:'upload',wallet,proof:bs58.encode(signed.signature),stamp,data})).uri
}
export async function pack(tx,kp,blockhash,user){
 tx.recentBlockhash=blockhash;tx.feePayer=user
 let bytes,message
 if(kp&&tx.instructions.length>2){
  // Fetch only the frozen public table. The SDK matches its entries to the locally built instructions.
  const id=new PublicKey('6rZuW7Kh9C5dGENPChACcyDd6vJ1KdT5XeFVEPvYb2uW')
  const {value:table}=await conn.getAddressLookupTable(id,{commitment:'finalized'})
  ensure(table?.isActive()&&!table.state.authority,'Launch lookup table unavailable. Retry before signing.')
  message=new TransactionMessage({payerKey:user,recentBlockhash:blockhash,instructions:tx.instructions}).compileToV0Message([table])
  const versioned=new VersionedTransaction(message)
  versioned.sign([kp]);bytes=versioned.serialize()
 }else{
  if(kp)tx.partialSign(kp)
  message=tx.compileMessage()
  bytes=tx.serialize({requireAllSignatures:false,verifySignatures:true})
 }
 ensure(bytes.length<=1232,'Transaction too large. Shorten the name or choose no initial buy.')
 return {bytes,message}
}
export async function vaults(wallet){
 const user=new PublicKey(wallet),pump=creatorVaultPda(user),amm=ammCreatorVaultPda(user)
 ensure(PublicKey.isOnCurve(user.toBytes()),'Select a wallet signer. Program-derived authorities require a separate claim process.')
 const addresses=[pump,ata(NATIVE_MINT,amm,true),ata(USDC,pump,true),ata(USDC,amm,true),ata(NATIVE_MINT,user)]
 const {context,value}=await conn.getMultipleAccountsInfoAndContext(addresses,{commitment:'finalized'})
 const tokens=(i,owner,mint)=>{
  if(!value[i])return 0n
  const info=unpackAccount(addresses[i],value[i],TOKEN_PROGRAM_ID)
  ensure(info.owner.equals(owner)&&info.mint.equals(mint),'Unexpected creator token account.')
  return info.amount
 }
 const rent=value[0]?await conn.getMinimumBalanceForRentExemption(value[0].data.length):0
 ensure(!value[0]||value[0].owner.equals(PUMP_PROGRAM_ID)||value[0].owner.equals(PublicKey.default),'Unexpected vault program.')
 return {wallet,slot:context.slot,hasWrappedAccount:!!value[4],addresses:addresses.slice(0,4).map(x=>x.toBase58()),
  SOL:[BigInt(Math.max(0,(value[0]?.lamports||0)-rent)),tokens(1,amm,NATIVE_MINT)],
  USDC:[tokens(2,pump,USDC),tokens(3,amm,USDC)]}
}
export async function claimInstructions(user,currency,balances){
 const online=new OnlinePumpSdk(conn)
 const [curve,swap]=balances[currency]
 ensure(curve+swap>0n,'No claimable balance for this currency.')
 const ops=currency==='SOL'?await online.collectCoinCreatorFeeInstructions(user):await online.collectCoinCreatorFeeV2Instructions(user,USDC,TOKEN_PROGRAM_ID)
 const instructions=ops.filter(i=>{
  if(i.programId.equals(PUMP_PROGRAM_ID))return curve>0n
  if(i.programId.equals(PUMP_AMM_PROGRAM_ID))return swap>0n
  if(i.programId.equals(TOKEN_PROGRAM_ID)){
   ensure(i.data[0]===9&&i.keys[0].pubkey.equals(ata(NATIVE_MINT,user))&&i.keys[1].pubkey.equals(user),'Unexpected token operation.')
   return currency==='SOL'&&swap>0n&&!balances.hasWrappedAccount
  }
  if(currency==='SOL'&&swap===0n)return false
  ensure(i.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)&&i.keys[2].pubkey.equals(user),'Unexpected fee destination.')
  return currency!=='SOL'||swap>0n
 })
 for(const id of [PUMP_PROGRAM_ID,PUMP_AMM_PROGRAM_ID]){
  const expected=id.equals(PUMP_PROGRAM_ID)?curve:swap
  if(expected>0n)ensure(instructions.some(i=>i.programId.equals(id)&&i.keys.some(k=>k.pubkey.equals(user))),'Incomplete creator claim.')
 }
 return instructions
}
export async function claimStatus(signature){
 const status=(await conn.getSignatureStatuses([signature],{searchTransactionHistory:true})).value[0]
 if(status?.err)throw Error('Transaction failed. Inspect the receipt before retrying.')
 if(status?.confirmationStatus!=='finalized'){const e=Error('Waiting for finality.');e.status=202;throw e}
 return status.slot
}
export async function prepare(kind,data,status){
 const wallet=address();validSession(wallet)
 const user=new PublicKey(wallet)
 const tx=new Transaction()
 let kp,recheck,proof={kind,mint:data.mint,campaign:data.campaign}
 ensure(await conn.getGenesisHash()==='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','Unexpected Solana network.')
 if(kind==='launch'){
  const balance=await conn.getBalance(user)
  ensure(balance>0,'This account needs SOL for mainnet fees and account creation.')
  status('Approve the public metadata message. This does not issue the coin.')
  const uri=await upload(data,wallet)
  kp=Keypair.generate();proof.mint=kp.publicKey.toBase58()
  status('Building your Pump creation transaction…')
  const instructions=await launchInstructions(data,user,kp.publicKey,uri)
  if(instructions.length===1)tx.add(ComputeBudgetProgram.setComputeUnitLimit({units:400000}))
  tx.add(...instructions)
 }else if(kind==='claim'){
  ensure(wallet===data.destination&&['SOL','USDC'].includes(data.currency),'Reconnect the selected creator wallet.')
  const balances=await vaults(wallet)
  ensure(String(balances[data.currency][0]+balances[data.currency][1])===data.baseUnits,'The vault balance changed. Refresh and review again.')
  tx.add(...await claimInstructions(user,data.currency,balances))
  proof={kind,currency:data.currency,wallet}
 }else if(kind==='campaign'){
  proof.mint=data.name;await api({action:'mint',mint:data.name})
  proof.plan=data;tx.add(message('campaign:'+data.name+':'+await digest(data)))
 }else if(kind==='join'){
  ensure(wallet!==data.parent&&wallet!==data.root,'An invitation must be accepted by another wallet.')
  proof.parent=data.parent;tx.add(message('join:'+data.campaign+':'+data.parent))
 }else if(kind==='delivery'){
  ensure(wallet===data.root,'Connect the campaign root to deliver tokens.')
  const targets=data.recipients||[data.recipient]
  ensure(targets.length>=1&&targets.length<=4&&new Set(targets).size===targets.length,'Invalid recipient list.')
  const checkQueue=async()=>Promise.all(targets.map(async w=>{
   ensure(new PublicKey(w).toBase58()===w&&w!==wallet,'Invalid recipient.')
   const statusUrl=cfg.endpoint+'/rest/v1/hz_receipts?campaign=eq.'+data.campaign+'&or=(and(kind.eq.join,signer.eq.'+w+'),and(kind.eq.delivery,recipient.eq.'+w+'))&select=kind,signer,recipient,mint'
   const result=await fetch(statusUrl,{headers,cache:'no-store',signal:AbortSignal.timeout(10000)})
   ensure(result.ok,'Cannot verify the selected recipient.')
   const records=await result.json()
   ensure(records.length===1&&records[0].kind==='join'&&records[0].signer===w&&records[0].mint===data.mint,'Recipient must be enrolled and not previously paid. Refresh the queue.')
  }))
  await checkQueue()
  recheck=checkQueue
  const {program,decimals}=await api({action:'mint',mint:data.mint})
  const mint=new PublicKey(data.mint),token=new PublicKey(program)
  const source=ata(mint,user,false,token),amount=atomic(data.amount,decimals)
  ensure(amount>0n&&amount*BigInt(targets.length)<=18446744073709551615n,'Check delivery amount.')
  if(targets.length>1){
   proof.recipients=targets
   tx.add(message('batch:'+data.campaign+':'+await digest(targets)))
  }else{
   proof.recipient=targets[0]
   tx.add(message('delivery:'+data.campaign+':'+targets[0]))
  }
  for(const w of targets){
   const recipient=new PublicKey(w),dest=ata(mint,recipient,false,token)
   tx.add(createATA(user,dest,recipient,mint,token),transfer(source,mint,dest,user,amount,decimals,[],token))
  }
 }else throw Error('Unknown operation.')
 status('Checking network costs and simulating this transaction…')
 const {blockhash,lastValidBlockHeight}=await conn.getLatestBlockhash()
 const {bytes,message:txMessage}=await pack(tx,kp,blockhash,user)
 const sim=(await api({jsonrpc:'2.0',id:1,method:'simulateTransaction',params:[Buffer.from(bytes).toString('base64'),{encoding:'base64',sigVerify:false,commitment:'confirmed',accounts:{encoding:'base64',addresses:[wallet]}}]})).result.value
 ensure(!sim.err,'Preflight rejected. '+JSON.stringify(sim.err)+' Check SOL, token balance and wallet restrictions.')
 const [fee,bal]=await Promise.all([conn.getFeeForMessage(txMessage),conn.getBalance(user)])
 ensure(fee.value!=null,'Blockhash expired. Review again.')
 const debit=sim.accounts?.[0]?Math.max(0,bal-sim.accounts[0].lamports):null
 return {wallet,proof,fee:fee.value,debit,async send(){
  if(recheck)await recheck()
  if(data.official){
   const res=await fetch(cfg.endpoint+'/rest/v1/hostzero_public_v1?channel=eq.official&select=mint',{headers,cache:'no-store',signal:AbortSignal.timeout(8000)})
   ensure(res.ok&&(await res.json())[0]?.mint===data.mint,'Official mint changed or could not be verified. Refresh the campaign.')
  }
  validSession(wallet)
  ensure(await conn.getBlockHeight()<lastValidBlockHeight-6,'Quote expired. Close and review again.')
  const [result]=await current.features['solana:signAndSendTransaction'].signAndSendTransaction({account,chain:'solana:mainnet',transaction:bytes,options:{preflightCommitment:'confirmed',skipPreflight:false}})
  return {...proof,signature:bs58.encode(result.signature)}
 }}
}


