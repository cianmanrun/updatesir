'use strict';
// Dedicated HostZero operator. Never load a creator's personal wallet.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const web=require('@solana/web3.js'),spl=require('@solana/spl-token'),pump=require('@pump-fun/pump-sdk'),swap=require('@pump-fun/pump-swap-sdk');
const {PublicKey,Transaction,TransactionInstruction,Keypair,Connection}=web;
const {NATIVE_MINT,TOKEN_2022_PROGRAM_ID,TOKEN_PROGRAM_ID,ASSOCIATED_TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync:ata}=spl;
const BN=require('bn.js'),bs58=require('bs58').default;
const operator='Xo1rnEWc3QUXxDqEwPLJNYja4dEqBEc7V8ZZ6yyz2KE',memo=new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const unit=1000000n,lot=100n,limit=10000000,day=50000000,reserve=10000000;
const net='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const directory=path.join(process.env.LOCALAPPDATA||'.','HostZeroOperator');
const file=n=>path.join(directory,n);
const wait=t=>new Promise(r=>setTimeout(r,t));
const check=(ok,m)=>{if(!ok)throw Error(m)};
const msg=text=>new TransactionInstruction({keys:[],programId:memo,data:Buffer.from('HostZero:v1:'+text)});
const official=s=>new PublicKey(s).toBase58()===s;
function policy(state,user,mint){
 const config=state.sharingConfig,curve=state.bondingCurve;
 check(config?.mint.equals(mint)&&curve?.creator.equals(pump.feeSharingConfigPda(mint)),'Fee sharing is not attached to this mint');
 check(curve.quoteMint.equals(NATIVE_MINT)||curve.quoteMint.equals(PublicKey.default),'SOL pairs only');
 check(config.shareholders.length===1&&config.shareholders[0].address.equals(user)&&config.shareholders[0].shareBps===10000,'Expected 100% of creator fees assigned to HostZero');
}
function priorityPath(campaign,mint,limit=100){
 return 'hz_priority?campaign=eq.'+campaign+'&mint=eq.'+mint+'&select=signer,signature,slot&order=position.asc&limit='+limit
}
function required(n,inventory){
 const gap=BigInt(n)*unit-inventory;
 if(gap<=0n||inventory>=unit)return 0n;
 return gap<unit*lot?gap:unit*lot
}
function budget(used,balance,earned,maximum){
 return maximum>0&&maximum<=limit&&maximum<=earned&&used+maximum<=day&&balance-maximum>=reserve
}
function transfer(user,mint,token,campaign,member){
 const w=new PublicKey(member);
 check(PublicKey.isOnCurve(w.toBytes())&&!w.equals(user),'Invalid recipient');
 const source=ata(mint,user,false,token),dest=ata(mint,w,false,token);
 return [msg('delivery:'+campaign+':'+member),spl.createAssociatedTokenAccountIdempotentInstruction(user,dest,w,mint,token),spl.createTransferCheckedInstruction(source,mint,dest,user,unit,6,[],token)]
}
async function buy(c,user,mint,token,quantity,curve){
 check(quantity>0n&&quantity<=unit*lot,'Inventory target out of bounds');
 const amount=new BN(quantity.toString()),slippage=1;
 if(!curve.complete){
  const sdk=new pump.OnlinePumpSdk(c);
  const [global,feeConfig,state]=await Promise.all([sdk.fetchGlobal(),sdk.fetchFeeConfig(),sdk.fetchBuyState(mint,user,token)]);
  check(state.bondingCurve.realTokenReserves.gte(amount),'Waiting for migration');
  const solAmount=pump.getBuySolAmountFromTokenAmount({global,feeConfig,mintSupply:state.bondingCurve.tokenTotalSupply,bondingCurve:state.bondingCurve,amount,quoteMint:NATIVE_MINT});
  return pump.PUMP_SDK.buyInstructions({...state,global,mint,user,amount,solAmount,slippage,tokenProgram:token})
 }
 const sdk=new swap.OnlinePumpAmmSdk(c);
 const state=await sdk.swapSolanaState(pump.canonicalPumpPoolPda(mint),user);
 check(state.pool.baseMint.equals(mint)&&state.pool.quoteMint.equals(NATIVE_MINT),'Unexpected PumpSwap pair');
 check(!state.userQuoteAccountInfo,'Existing wrapped SOL account requires owner review');
 return swap.PUMP_AMM_SDK.buyBaseInput(state,amount,slippage)
}
function maxBuy(instructions,qty){
 const ix=instructions.filter(i=>[pump.PUMP_PROGRAM_ID.toBase58(),pump.PUMP_AMM_PROGRAM_ID.toBase58()].includes(i.programId.toBase58())&&i.data.subarray(0,8).toString('hex')==='66063d1201daebea');
 check(ix.length===1&&ix[0].data.readBigUInt64LE(8)===qty,'Unrecognized purchase');
 const max=Number(ix[0].data.readBigUInt64LE(16));
 check(max>0&&max<=limit,'Quote exceeds order limit');
 return max
}
function openStore(location){
 const db=new DatabaseSync(location);
 db.exec("pragma synchronous=FULL; create table if not exists journal(sig text primary key,mint text,kind text,wallet text,raw text,height integer,status text,delta integer default 0,stamp integer,proof text); create unique index if not exists one_drop on journal(mint,wallet) where kind='delivery' and status!='failed'; create unique index if not exists one_pending on journal((1)) where status='pending';");
 return db
}
async function run(){
 const input=require('node:readline').createInterface({input:process.stdin,terminal:false});
 const encoded=await new Promise(resolve=>input.once('line',resolve));input.close();
 const seed=Buffer.from(encoded.trim(),'base64'),kp=Keypair.fromSeed(seed),user=kp.publicKey;
 seed.fill(0);
 check(user.toBase58()===operator,'Incorrect signer');
 const walletKey=crypto.createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),kp.secretKey.slice(0,32)]),type:'pkcs8',format:'der'});
 const db=openStore(file('receipts.sqlite'));
 const cfg=fs.readFileSync(path.join(__dirname,'config.js'),'utf8');
 const endpoint=cfg.match(/endpoint:'([^']+)'/)[1],reader=cfg.match(/reader:'([^']+)'/)[1];
 check(endpoint==='https://pogzvrauvophhmeqxhsj.supabase.co','Unexpected receipt server');
 const request=async(route,body)=>{
  const r=await fetch(endpoint+(body?'/functions/v1/hostzero-v1':'/rest/v1/'+route),{method:body?'POST':'GET',headers:{apikey:reader,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
  if(!r.ok||r.status===202)throw Error('Registry '+r.status);
  return r.json()
 };
 const paused=()=>fs.existsSync(file('paused'));
 function selected(){
  if(paused()||!fs.existsSync(file('live-mint.txt')))return '';
  const m=fs.readFileSync(file('live-mint.txt'),'utf8').trim();return m&&official(m)?m:''
 }
 const last={};let lastReport=0,activeContext;
 function local(state){
  const r={...state,wallet:operator,checked:new Date().toISOString()};
  fs.writeFileSync(file('status.tmp'),JSON.stringify(r));fs.renameSync(file('status.tmp'),file('status.json'))
 }
 async function report(ctx,phase){
  const {mint,campaign}=ctx;
  const sums=db.prepare("select coalesce(sum(case when kind='claim' and delta>0 then delta else 0 end),0) claimed,coalesce(sum(case when delta<0 then -delta else 0 end),0) spent from journal where mint=? and status!='pending'").get(mint);
  const records=db.prepare("select sig,kind,delta,stamp from journal where mint=? and status='done' order by stamp desc limit 4").all(mint);
  const report={mint,campaign,phase,...last,...sums,records,stamp:Date.now()};
  local(report);
  if(Date.now()-lastReport<20000)return;
  const proof=bs58.encode(crypto.sign(null,Buffer.from('HostZero:status:v1:'+JSON.stringify(report)),walletKey));
  await request('',{action:'operator',report,proof});lastReport=Date.now()
 }
 async function current(m){
  const [config]=await request('hz_activation?channel=eq.official&phase=eq.active&select=mint,signature,signer');
  check(config?.mint===m&&selected()===m,'Waiting for the verified official mint');
  return {mint:m,campaign:config.signature,creator:config.signer}
 }
 const providers=['https://solana-rpc.publicnode.com','https://api.mainnet-beta.solana.com'];
 let provider=0;
 const connection=()=>new Connection(providers[provider%providers.length],{commitment:'finalized',disableRetryOnRateLimit:true,fetch:(u,o)=>fetch(u,{...o,signal:AbortSignal.timeout(8500)})});
 async function reconcile(c,item){
  const response=await c.getSignatureStatuses([item.sig],{searchTransactionHistory:true});
  const st=response.value[0];
  if(!st){
   if(await c.getBlockHeight('finalized')>item.height+20)throw Error('Uncertain transaction. Review before continuing');
   if(selected()===item.mint){
    await current(item.mint);
    await c.sendRawTransaction(Buffer.from(item.raw,'base64'),{skipPreflight:false,maxRetries:1,preflightCommitment:'confirmed'})
   }
   return
  }
  if(st.confirmationStatus!=='finalized')return;
  const tx=await c.getTransaction(item.sig,{commitment:'finalized',maxSupportedTransactionVersion:0});
  check(tx?.meta&&tx.transaction.signatures[0]===item.sig,'Awaiting final receipt');
  const delta=tx.meta.postBalances[0]-tx.meta.preBalances[0];
  if(!tx.meta.err&&item.kind==='delivery'){
   const receipt=await request('',JSON.parse(item.proof));
   check(receipt.recipient===item.wallet&&receipt.signature===item.sig,'Receipt mismatch')
  }
  db.prepare('update journal set status=?,delta=?,raw=null where sig=?').run(tx.meta.err?'failed':'done',delta,item.sig);
  lastReport=0
 }

 async function cycle(){
  const m=selected();
  if(!m){activeContext=null;local({phase:'Standby. Awaiting a pinned official mint.'});return 3000}
  const ctx=await current(m),mint=new PublicKey(m),c=connection();
  if(activeContext?.mint!==m){for(const name of Object.keys(last))delete last[name];lastReport=0}
  activeContext=ctx;
  check(await c.getGenesisHash()===net,'Not mainnet');
  const pending=db.prepare("select * from journal where status='pending'").get();
  if(pending){
   check(pending.mint===m,'Pending transaction for another mint');
   await reconcile(c,pending);
   return 4500
  }
  const sdk=new pump.OnlinePumpSdk(c);
  const [state,info,balance]=await Promise.all([sdk.fetchDistributionState(mint,{}).catch(e=>{if(/Sharing config not found/.test(e.message))return null;throw e}),c.getAccountInfo(mint),c.getBalance(user)]);
  if(!state){await report(ctx,'Waiting for Pump fee sharing');return 30000}
  try{policy(state,user,mint)}catch(e){await report(ctx,e.message);return 30000}
  const token=info.owner;
  check((token.equals(TOKEN_2022_PROGRAM_ID)||token.equals(TOKEN_PROGRAM_ID))&&spl.unpackMint(mint,info,token).decimals===6,'Unexpected mint');
  last.balance=balance;
  if(balance<1000000){await report(ctx,'Waiting for fee balance');return 25000}
  const {campaign}=ctx;
  const source=ata(mint,user,false,token);
  const [account,queue]=await Promise.all([c.getAccountInfo(source),request(priorityPath(campaign,m))]);
  const inventory=account?spl.unpackAccount(source,account,token).amount:0n;
  last.inventory=inventory.toString();last.queued=Math.min(100,queue.length);
  const fees=await sdk.getMinimumDistributableFee(mint,user,{payer:user});
  last.available=fees.distributableFees.toNumber();
  const used=db.prepare("select coalesce(sum(-delta),0) val from journal where delta<0 and stamp>?").get(Date.now()-86400000).val;
  const earnings=db.prepare("select coalesce(sum(delta),0) val from journal where mint=? and status!='pending'").get(m).val;
  const failures=db.prepare("select count(*) n from journal where status='failed' and stamp>?").get(Date.now()-3600000).n;
  if(failures>=3||used>=day){await report(ctx,'Execution paused by cost or error limit');return 60000}
  const first=queue[0]?.signer;
  let instructions,kind,qty=0n;
  if(fees.canDistribute&&last.available>=100000&&(!first||earnings<=0||balance<=reserve||Date.now()-(db.prepare(`select max(stamp) t from journal where mint=? and kind='claim'`).get(m).t||0)>60000)){
   kind='claim';
   instructions=(await sdk.buildDistributeCreatorFeesInstructions(mint,{payer:user})).instructions
  }else if(!first){
   await report(ctx,'Watching invitations and creator fees');return 20000
  }else if(balance<=reserve||earnings<=0){
   await report(ctx,'Waiting for creator fees');return 24000
  }else if(inventory<unit){
   kind='buy';qty=required(queue.length,inventory);
   instructions=await buy(c,user,mint,token,qty,state.bondingCurve)
  }else{
   kind='delivery';
   check(first!==ctx.creator&&official(first)&&!db.prepare("select 1 from journal where mint=? and wallet=? and status!='failed'").get(m,first),'Check duplicate delivery');
   const enrollment=await request('hz_receipts?signature=eq.'+queue[0].signature+'&kind=eq.join&campaign=eq.'+campaign+'&mint=eq.'+m+'&signer=eq.'+first);
   check(enrollment.length===1,'Invalid enrollment');
   instructions=transfer(user,mint,token,campaign,first)
  }
  const allowed=[pump.PUMP_PROGRAM_ID,pump.PUMP_AMM_PROGRAM_ID,pump.PUMP_FEE_PROGRAM_ID,ASSOCIATED_TOKEN_PROGRAM_ID,token,TOKEN_PROGRAM_ID,web.SystemProgram.programId,memo];
  check(instructions.length>0&&instructions.every(i=>allowed.some(p=>i.programId.equals(p))&&i.keys.every(k=>!k.isSigner||k.pubkey.equals(user))),'Unexpected program or signer');
  const {blockhash,lastValidBlockHeight}=await c.getLatestBlockhash('confirmed');
  const tx=new Transaction({feePayer:user,recentBlockhash:blockhash}).add(...instructions);
  const compiled=tx.compileMessage(),preflight=new web.VersionedTransaction(compiled);
  const watch=[user.toBase58(),source.toBase58()];
  if(kind==='delivery')watch.push(ata(mint,new PublicKey(first),false,token).toBase58());
  const sim=await c.simulateTransaction(preflight,{commitment:'confirmed',sigVerify:false,accounts:{encoding:'base64',addresses:watch}});
  check(!sim.value.err&&sim.value.accounts?.[0],'Preflight rejected. No funds sent');
  const debit=balance-sim.value.accounts[0].lamports;
  const readToken=a=>a?Buffer.from(a.data[0],'base64').readBigUInt64LE(64):0n;
  const after=readToken(sim.value.accounts[1]);
  if(kind==='claim'){
   check(debit<0&&after===inventory,'No positive net claim')
  }else{
   check(debit>0,'Check balance change');
   let cost=debit;
   if(kind==='buy'){
    check(after-inventory===qty,'Unexpected purchase amount');
    const ceiling=maxBuy(instructions,qty);
    cost=debit+ceiling // conservative upper bound includes the full quoted maximum again
   }else{
    check(inventory-after===unit&&sim.value.accounts[2],'Unexpected delivery amount');
    const still=await request(priorityPath(campaign,m,1));
    check(still.length===1&&still[0].signer===first&&still[0].signature===queue[0].signature,'Distribution queue changed')
   }
   if(!budget(used,balance,earnings,cost)){await report(ctx,'Waiting for available fee budget');return 25000}
  }
  check((await current(m)).campaign===campaign,'Campaign changed');
  check(!paused()&&selected()===m,'Paused');
  check((await c.isBlockhashValid(blockhash,{commitment:'confirmed'})).value,'Blockhash expired');
  const recheck=await sdk.fetchDistributionState(mint,{});
  policy(recheck,user,mint);
  check(!paused()&&selected()===m,'Paused');
  tx.sign(kp);
  const sig=bs58.encode(tx.signature),bytes=tx.serialize();
  const proof=kind==='delivery'?JSON.stringify({action:'record',kind,signature:sig,mint:m,campaign,recipient:first}):null;
  db.prepare("insert into journal(sig,mint,kind,wallet,raw,height,status,stamp,proof) values(?,?,?,?,?,?,'pending',?,?)").run(sig,m,kind,kind==='delivery'?first:null,bytes.toString('base64'),lastValidBlockHeight,Date.now(),proof);
  await c.sendRawTransaction(bytes,{skipPreflight:false,maxRetries:1,preflightCommitment:'confirmed'});
  return 5000
 }
 while(!paused()){
  let delay=16000;
  try{delay=await cycle()}
  catch(e){
   provider++;
   if(activeContext&&selected()===activeContext.mint)try{
    await report(activeContext,/Uncertain transaction/.test(e.message)?'Receipt uncertain. Review required.':'Execution delayed. Retrying automatically.')
   }catch{}
   local({phase:'Retrying',reason:String(e.message).split('\n')[0].slice(0,110)})}
  await wait(delay)
 }
 local({phase:'Paused'});db.close()
}
module.exports={priorityPath,transfer,budget,required,policy,openStore,buy,maxBuy,operator};
if(require.main===module){
 fs.writeFileSync(file('status.json'),JSON.stringify({phase:'Initializing',checked:new Date().toISOString()}));
 run().catch(e=>{fs.writeFileSync(file('status.json'),JSON.stringify({phase:'Startup failed',code:e.code||e.name}));process.exitCode=1})
}

