'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),esbuild=require('esbuild');
const {Keypair}=require('@solana/web3.js'),{PUMP_SDK}=require('@pump-fun/pump-sdk');
const bs58=require('bs58').default;
const {createHash,generateKeyPairSync,sign}=require('node:crypto');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const mint=Keypair.generate().publicKey.toBase58(),root=Keypair.generate().publicKey.toBase58(),wallet=Keypair.generate().publicKey.toBase58();
const sig=n=>bs58.encode(Buffer.alloc(64,n)),base='https://api.invalid';
const http=body=>new Response(JSON.stringify(body));
const memo=parsed=>({programId:'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',parsed:'HostZero:v1:'+parsed});
const body=fs.readFileSync('supabase/functions/hostzero-v1/index.ts','utf8').replace('npm:bs58@6.0.0','bs58');
const js=esbuild.transformSync(body,{loader:'ts',format:'cjs'}).code;
let handler;
const env={get:key=>key==='SUPABASE_URL'?base:undefined};
let tx,store=[],files=new Map(),task={},observation,ticket;
async function transport(url,options={}){
 const data=options.body&&typeof options.body==='string'?JSON.parse(options.body):null;
 if(url.startsWith(base+'/storage/v1/object/public/'))return http(files.get(url.replace('/public/','/')));
 if(url.startsWith(base+'/storage/')){files.set(url,data||options.body);return http({ok:true})}
 if(url.includes('hz_take')){
  if(!ticket||data.ticket!==ticket)return new Response('expired',{status:403})
  ticket=null;return http([{delivery:sig(3)}])
 }
 if(url.includes('hz_tasks')){if(data)task={...task,...data};return http([task])}
 if(url.includes('hz_followup'))return http(observation?[observation]:[])
 if(url.includes('hz_follow_write')){
  observation={balance:data.observed_balance,observed_at:new Date().toISOString(),purchase:data.purchase_id,bought_at:data.tx_time}
  return http(null)
 }
 if(data?.method==='getTokenAccountsByOwner')return http({result:{context:{slot:99},value:[{account:{data:{parsed:{info:{tokenAmount:{amount:'9'}}}}}}]}})
 if(data?.method==='getSignaturesForAddress')return http({result:[{slot:5,signature:sig(5)}]})
 if(url.includes('hz_activation?'))return http([{signature:sig(30)}]);
 if(url.includes('hz_throttle'))return http(true);
 if(url.includes('hz_receipts')){
  if(data){const rows=[data].flat();store.push(...rows);return http(rows)}
  const q=new URL(url).searchParams;
  return http(store.filter(x=>[...q].every(([k,v])=>k==='limit'||x[k]===v.slice(3))))
 }
 if(data.method==='getTransaction')return http({result:tx});
 if(data.method==='getAccountInfo')return http({result:{value:{owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',data:{parsed:{type:'mint',info:{isInitialized:true,decimals:6}}}}}});
 throw Error('unexpected request')
}
new Function('require','Deno','fetch',js)(require,{env,serve:fn=>handler=fn},transport);
const call=d=>handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify(d)}));
function receipt(n,signer,ins,meta={}){
 tx={slot:n,blockTime:n+1700000000,meta:{err:null,...meta},transaction:{signatures:[sig(n)],message:{accountKeys:[{signer:true,pubkey:signer}],instructions:ins}}};
 return {action:'record',signature:sig(n),mint}
}
test('mainnet verifier rejects wrong plans, unconfirmed transfers and zero recipient delta',async()=>{
 const plan={name:mint,sol:'1',unit:'0.001',share:'80',rate:'10',audience:'open'};
 const c={...receipt(1,root,[memo('campaign:'+mint+':'+hash(plan))]),kind:'campaign',plan};
 assert.equal((await call({...c,plan:{...plan,share:'90'}})).status,400);
 assert.equal((await call(c)).status,200);
 const j={...receipt(2,wallet,[memo('join:'+sig(1)+':'+root)]),kind:'join',campaign:sig(1),parent:root};
 assert.equal((await (await call(j)).json()).generation,1);
 const ix={programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',parsed:{type:'transferChecked',info:{mint,authority:root,destination:'token-account',tokenAmount:{decimals:6}}}};
 const d={...receipt(3,root,[memo('delivery:'+sig(1)+':'+wallet),ix],{fee:5000,postTokenBalances:[]}),kind:'delivery',recipient:wallet,campaign:sig(1)};
 tx.transaction.message.accountKeys.push({pubkey:'token-account'});
 assert.equal((await call(d)).status,400);
 tx.meta.postTokenBalances.push({owner:wallet,mint,accountIndex:1,uiTokenAmount:{amount:'6'}});
 tx.meta.err={error:1};assert.equal((await call(d)).status,400);
 tx.meta.err=null;assert.equal((await (await call(d)).json()).metadata.raw,'6');
 await call(d);assert.equal(store.length,3);
});
test('wallet proof, metadata integrity and Pump SDK create v2 receipt',async()=>{
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const user=bs58.encode(publicKey.export({type:'spki',format:'der'}).subarray(-32));
 const image='data:image/png;base64,'+fs.readFileSync('guest.png').toString('base64');
 const data={name:'Sample',symbol:'QA',image,distribution:80};
 const stamp=Date.now(),message='HostZero | publish public token metadata\nWallet: '+user+'\nName: Sample (QA)\nSHA256: '+hash(data)+'\nTime: '+stamp;
 const input={action:'upload',wallet:user,data,stamp,proof:bs58.encode(sign(null,Buffer.from(message),privateKey))};
 assert.equal((await call({...input,data:{...data,name:'Changed'}})).status,403);
 const response=await call(input);assert.equal(response.status,200);
 const {uri}=await response.json();
 const {PublicKey}=require('@solana/web3.js');
 const i=await PUMP_SDK.createV2Instruction({name:data.name,symbol:data.symbol,mint:new PublicKey(mint),user:new PublicKey(user),creator:new PublicKey(user),mayhemMode:false,uri});
 const req={...receipt(4,user,[{programId:i.programId.toBase58(),accounts:i.keys.map(k=>k.pubkey.toBase58()),data:bs58.encode(i.data)}]),kind:'launch'};
 tx.transaction.message.accountKeys.push({signer:true,pubkey:mint});
 const r=await call(req);assert.equal(r.status,200);assert.equal((await r.json()).metadata.symbol,'QA')
});
test('arbitrary broadcasts are not an RPC gateway operation',async()=>{
 assert.equal((await call({method:'sendTransaction',jsonrpc:'2.0',params:[]})).status,400)
});

test('worker checks a verified purchase and a consumed ticket cannot run twice',async()=>{
 assert.equal((await call({action:'worker',ticket:'invalid'})).status,403)
 const first=store.find(r=>r.kind==='delivery')
 first.metadata.destination=Keypair.generate().publicKey.toBase58()
 const buy={programId:'6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',accounts:[wallet,mint],data:bs58.encode(Buffer.from('66063d1201daebea','hex'))}
 const balance=amount=>({owner:wallet,mint,uiTokenAmount:{amount}})
 receipt(5,wallet,[],{fee:5000,preBalances:[100000],postBalances:[50000],preTokenBalances:[balance('6')],postTokenBalances:[balance('9')]})
 assert.equal((await call({action:'follow',delivery:sig(3),purchase:sig(5)})).status,400)
 tx.transaction.message.instructions=[buy]
 ticket=crypto.randomUUID()
 const req={action:'worker',ticket}
 assert.deepEqual(await (await call(req)).json(),{checked:1,failed:0})
 assert.equal(observation.purchase,sig(5))
 assert.equal(task.checkpoint,sig(5))
 assert.ok(task.scanned_at)
 assert.notEqual((await call(req)).status,200)
})

test('external mint discovery reads the signed Pump user and rejects substituted proofs',async()=>{
 const creation=new Function('require','Deno','fetch',js+';return creation')(require,{env,serve(){}},transport)
 const {PublicKey}=require('@solana/web3.js')
 const i=await PUMP_SDK.createV2Instruction({name:'External',symbol:'EX',mint:new PublicKey(mint),user:new PublicKey(root),creator:new PublicKey(wallet),mayhemMode:false,uri:'https://example.invalid/'})
 const ix={programId:i.programId.toBase58(),accounts:i.keys.map(k=>k.pubkey.toBase58()),data:bs58.encode(i.data)}
 receipt(9,wallet,[ix])
 assert.equal(creation(tx,mint,sig(9)),undefined)
 tx.transaction.message.accountKeys.push({pubkey:root,signer:true})
 const verified=creation(tx,mint,sig(9))
 assert.equal(verified.signer,root);assert.equal(verified.metadata.creator,wallet)
 assert.equal(verified.metadata.symbol,'EX')
 assert.equal(creation(tx,wallet,sig(9)),undefined)
 assert.equal(creation(tx,mint,sig(10)),undefined)
 tx.meta.err='failed';assert.equal(creation(tx,mint,sig(9)),undefined)
 assert.equal((await call({action:'activate',ticket:'invalid'})).status,403)
})
test('batch verifies all four opt-ins and destinations and accounts for the fee once',async()=>{
 const recipients=Array.from({length:4},()=>Keypair.generate().publicKey.toBase58())
 const campaign=sig(1)
 const ix=recipients.map((w,i)=>({programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',parsed:{type:'transferChecked',info:{mint,authority:root,destination:'dest'+i,tokenAmount:{decimals:6}}}}))
 const postTokenBalances=recipients.map((owner,i)=>({owner,mint,accountIndex:i+1,uiTokenAmount:{amount:'999'}}))
 const proof={...receipt(15,root,[memo('batch:'+campaign+':'+hash(recipients)),...ix],{fee:5001,postTokenBalances}),kind:'delivery',recipients,campaign}
 recipients.forEach((w,i)=>tx.transaction.message.accountKeys.push({pubkey:'dest'+i}))
 assert.equal((await call(proof)).status,400)
 recipients.forEach((signer,i)=>store.push({campaign,signature:sig(i+10),kind:'join',slot:10+i,signer,parent:root,generation:1}))
 assert.equal((await call({...proof,recipients:recipients.slice().reverse()})).status,400)
 postTokenBalances[2].uiTokenAmount.amount='0'
 assert.equal((await call(proof)).status,400)
 postTokenBalances[2].uiTokenAmount.amount='999'
 assert.equal((await call(proof)).status,200)
 const rows=store.filter(r=>r.metadata?.transaction===proof.signature)
 assert.deepEqual(rows.map(r=>r.recipient),recipients)
 assert.equal(rows.reduce((a,r)=>a+r.metadata.fee,0),5001)
 assert.equal(new Set(rows.map(r=>r.signature)).size,4)
 const size=store.length
 assert.equal((await call(proof)).status,200);assert.equal(store.length,size)
})


test('external campaign requires its own one-token operator receipt and an active root',async()=>{
 const r=Keypair.generate().publicKey.toBase58(),to=Keypair.generate().publicKey.toBase58();
 const host='Xo1rnEWc3QUXxDqEwPLJNYja4dEqBEc7V8ZZ6yyz2KE';
 const account='recipient-account';
 store.push({kind:'campaign',signature:sig(30),campaign:sig(30),mint,signer:r,slot:30,metadata:{external:true}})
 store.push({kind:'join',signature:sig(31),campaign:sig(30),mint,signer:to,parent:r,slot:31,generation:1})
 const transfer={programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',parsed:{type:'transferChecked',info:{mint,authority:host,destination:account,tokenAmount:{decimals:6,amount:'1000000'}}}};
 const post={owner:to,mint,accountIndex:1,uiTokenAmount:{amount:'900000'}};
 const p={...receipt(32,r,[memo('delivery:'+sig(30)+':'+to),transfer],{fee:5000,postTokenBalances:[post]}),campaign:sig(30),recipient:to,kind:'delivery'};
 tx.transaction.message.accountKeys.push({pubkey:account})
 assert.equal((await call(p)).status,400);
 tx.transaction.message.accountKeys[0].pubkey=host;
 assert.equal((await call(p)).status,400);
 post.uiTokenAmount.amount='1000000';
 assert.equal((await call(p)).status,200);
 assert.equal(store.at(-1).recipient,to);
 const fake={campaign:sig(30),mint,stamp:Date.now()};
 assert.equal((await call({action:'operator',report:fake,proof:sig(30)})).status,403)
});


test('custom domain can call the API without accepting lookalike origins',async()=>{
 const preflight=origin=>handler(new Request('https://example.invalid',{method:'OPTIONS',headers:{origin}}))
 const allowed='https://guestinside.xyz'
 const denied=allowed+'.invalid'
 assert.equal((await preflight(allowed)).headers.get('access-control-allow-origin'),allowed)
 assert.notEqual((await preflight(denied)).headers.get('access-control-allow-origin'),denied)
})
