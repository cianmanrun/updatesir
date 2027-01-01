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
let tx,store=[],files=new Map();
async function transport(url,options={}){
 const data=options.body&&typeof options.body==='string'?JSON.parse(options.body):null;
 if(url.startsWith(base+'/storage/v1/object/public/'))return http(files.get(url.replace('/public/','/')));
 if(url.startsWith(base+'/storage/')){files.set(url,data||options.body);return http({ok:true})}
 if(url.includes('hz_throttle'))return http(true);
 if(url.includes('hz_receipts')){
  if(data){store.push(data);return http([data])}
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
 const image='data:image/png;base64,'+fs.readFileSync('hostzero.png').toString('base64');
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
