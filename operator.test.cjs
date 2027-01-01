'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {PublicKey,Keypair,Transaction}=require('@solana/web3.js');
const spl=require('@solana/spl-token'),pump=require('@pump-fun/pump-sdk'),bs58=require('bs58').default;
const {required,budget,openStore,transfer,policy,maxBuy}=require('./operator.cjs');
const fresh=()=>Keypair.generate().publicKey;
test('one token per wallet and rolling stock, no buys while stock remains',()=>{
 assert.equal(required(0,0n),0n);assert.equal(required(5,1000000n),0n);
 assert.equal(required(1,0n),1000000n);assert.equal(required(6,200n),5999800n);
 assert.equal(required(999,0n),100000000n)
});
test('budgets include rent, preserve SOL and reject external deposit as fee income',()=>{
 assert.equal(budget(0,20000000,0,100),false);
 assert.equal(budget(0,20000000,5000000,2000000),true);
 assert.equal(budget(0,10000000,5000000,5000),false);
 assert.equal(budget(49998000,20000000,5000000,5000),false);
 assert.equal(budget(0,90000000,90000000,10000001),false)
});
test('only the intended SOL mint and sole recipient pass, without guessing the split',()=>{
 const mint=fresh(),user=fresh(),curve={creator:pump.feeSharingConfigPda(mint),quoteMint:PublicKey.default};
 const state={bondingCurve:curve,sharingConfig:{mint,shareholders:[{address:user,shareBps:10000}]}};
 policy(state,user,mint);
 assert.throws(()=>policy(state,fresh(),mint));assert.throws(()=>policy(state,user,fresh()));
 state.sharingConfig.shareholders[0].shareBps=9000;
 assert.throws(()=>policy(state,user,mint));state.sharingConfig.shareholders[0].shareBps=10000;
 curve.quoteMint=fresh();assert.throws(()=>policy(state,user,mint))
});
test('one pending transaction per journal and duplicate payments are blocked',()=>{
 const db=openStore(':memory:');
 const add=db.prepare("insert into journal(mint,kind,sig,wallet,status) values('m','delivery',?,?,'pending')");
 add.run('a','w');assert.throws(()=>add.run('b','w2'));
 db.exec("update journal set status='done'");assert.throws(()=>add.run('c','w'));
 add.run('b','w2');db.close()
});
test('isolated signed transfers target only the recipient ATA for both SPL programs',()=>{
 for(const program of [spl.TOKEN_PROGRAM_ID,spl.TOKEN_2022_PROGRAM_ID]){
  const signer=Keypair.generate(),mint=fresh(),wallet=fresh(),campaign=bs58.encode(Buffer.alloc(64,4));
  const ins=transfer(signer.publicKey,mint,program,campaign,wallet.toBase58());
  const tx=new Transaction({recentBlockhash:fresh().toBase58(),feePayer:signer.publicKey}).add(...ins);
  tx.sign(signer);assert.ok(tx.verifySignatures());assert.ok(tx.serialize().length<1232);
  const ix=spl.decodeTransferCheckedInstruction(ins[2],program);
  assert.ok(ix.keys.destination.pubkey.equals(spl.getAssociatedTokenAddressSync(mint,wallet,false,program)));
  assert.equal(ix.data.amount,1000000n);
  assert.equal(ins[0].data.toString(),'HostZero:v1:delivery:'+campaign+':'+wallet.toBase58());
  assert.throws(()=>maxBuy(ins,1000000n))
 }
});
test('market stream rejects bad log origins and reconciles duplicate signatures',()=>{
 const stream=require('./stream.js');
 const pool=fresh(),wallet=fresh(),b=Buffer.alloc(184);
 b.set([103,244,82,31,44,245,119,119]);b.writeBigUInt64LE(1700000000n,8);b.writeBigUInt64LE(1000000n,16);
 b.writeBigUInt64LE(10000000n,112);b.set(pool.toBytes(),120);b.set(wallet.toBytes(),152);
 const m={pool:pool.toBase58(),usdSol:100},v={signature:'A'.repeat(87),err:null,logs:['Program '+pump.PUMP_AMM_PROGRAM_ID+' invoke [1]','Program data: '+b.toString('base64')]};
 const rows=stream.decode(v,m);assert.equal(rows[0].price,1);assert.equal(rows[0].wallet,wallet.toBase58());
 assert.equal(stream.merge(rows,rows).length,1);assert.equal(stream.decode(v,{...m,pool:'unknown'}).length,0);
 assert.equal(stream.decode({...v,err:{}},m).length,0);assert.equal(stream.decode({...v,logs:v.logs.slice(1)},m).length,0)
});


test('isolated worker reconciles claim, restock, delivery and duplicate-free final receipt',async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),web=require('@solana/web3.js');
 const key=Keypair.generate(),user=key.publicKey,m=fresh(),who=fresh(),campaign=bs58.encode(Buffer.alloc(64,7)),temp=fs.mkdtempSync(path.join(os.tmpdir(),'hz-qa-'));
 const issuer=fresh().toBase58(),wallet=who.toBase58(),token=spl.TOKEN_2022_PROGRAM_ID;
 const state={sharingConfig:{mint:m,shareholders:[{address:user,shareBps:10000}]},bondingCurve:{creator:pump.feeSharingConfigPda(m),quoteMint:PublicKey.default}};
 const send=[],receipts=[],mintData=Buffer.alloc(82);mintData[44]=6;mintData[45]=1;
 const balance=20000000;
 const account=qty=>{
  const data=Buffer.alloc(165);data.set(m.toBytes());data.set(user.toBytes(),32);
  data.writeBigUInt64LE(BigInt(qty),64);data[108]=1;return {data,owner:token}
 };
 function stubInstruction(order){
  const data=Buffer.alloc(24);
  if(order){data.set(Buffer.from('66063d1201daebea','hex'));data.writeBigUInt64LE(1000000n,8);data.writeBigUInt64LE(5000n,16)}
  return new web.TransactionInstruction({programId:pump.PUMP_PROGRAM_ID,keys:[],data})
 }
 const stub={fetchDistributionState:async()=>state,getMinimumDistributableFee:async()=>({distributableFees:{toNumber:()=>send.length?0:20000000},canDistribute:!send.length}),buildDistributeCreatorFeesInstructions:async()=>({instructions:[stubInstruction(false)]})};
 const fake={
  isBlockhashValid:async()=>({value:true}),getGenesisHash:async()=>'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  getLatestBlockhash:async()=>({blockhash:fresh().toBase58(),lastValidBlockHeight:200}),
  getBalance:async()=>balance,
  getAccountInfo:async a=>a.equals(m)?{owner:token,data:mintData}:send.length===2?account(1000000):null,
  simulateTransaction:async()=>{
   const i=send.length,qty=i===1?1000000:0;
   return {value:{err:null,accounts:[{lamports:balance+[20000000,-2100000,-2050000][i]}, {data:[account(qty).data.toString('base64')]}, {}]}}
  },
  getSignatureStatuses:async()=>({value:[{confirmationStatus:'finalized'}]}),
  getTransaction:async sig=>({transaction:{signatures:[sig]},meta:{err:null,preBalances:[balance],postBalances:[balance+[20000000,-2100000,-2050000][send.length-1]]}}),
  sendRawTransaction:async raw=>{const tx=web.Transaction.from(raw);assert.ok(tx.verifySignatures());send.push(tx)}
 };
 const get=async (url,options)=>{
  const body=options.body?JSON.parse(options.body):null;
  let result;
  if(url.includes('hz_activation?'))result=[{mint:m.toBase58(),signature:campaign,signer:issuer}];
  else if(url.includes('hz_priority?')){
   const q=new URL(url).searchParams;
   assert.equal(q.get('campaign'),'eq.'+campaign);
   assert.equal(q.get('mint'),'eq.'+m.toBase58());
   assert.equal(q.get('order'),'position.asc');
   result=receipts.length?[]:[{signer:wallet,signature:campaign}]
  }
  else if(url.includes('hz_receipts?'))result=[{}];
  else if(body?.action==='record'){assert.equal(body.recipient,wallet);receipts.push(body);result=body}
  else if(body?.action==='operator')result={saved:true};
  else throw Error('Unexpected request');
  return {ok:true,status:200,json:async()=>result}
 };
 const source=fs.readFileSync(path.join(__dirname,'operator.cjs'),'utf8')
  .replace(/const operator='[^']+'/,"const operator=key.publicKey.toBase58()")
  .replace(/const directory=.*?;/,'const directory=temp;')
  .replace(/ const input=require\('node:readline'\)[\s\S]*?seed.fill\(0\);/,' const kp=key,user=key.publicKey;')
  .replace(/ const connection=.*?;\r?\n/,' const connection=()=>fake;\n')
  .replaceAll('const sdk=new pump.OnlinePumpSdk(c);','const sdk=stub;')
  .replace('instructions=await buy(c,user,mint,token,qty,state.bondingCurve)','instructions=[stubInstruction(true)]')
  .replace(/ while\(!paused\(\)\)\{[\s\S]*?db.close\(\)/,' for(let i=0;i<7;i++)await cycle();db.close()')
  .split('if(require.main===module)')[0];
 assert.ok(!source.includes('new Connection('));
 fs.writeFileSync(path.join(temp,'live-mint.txt'),m.toBase58());
 const run=new Function('require','__dirname','module','fetch','fake','temp','key','stub','stubInstruction',source+';return run')(require,__dirname,{},get,fake,temp,key,stub,stubInstruction);
 await run();
 assert.equal(send.length,3);assert.equal(receipts.length,1);
 assert.equal(spl.decodeTransferCheckedInstruction(send[2].instructions[2],token).data.amount,1000000n);
 for(const filename of ['receipts.sqlite','status.json','live-mint.txt'])fs.unlinkSync(path.join(temp,filename));
 fs.rmdirSync(temp)
});



test('official dispatch and last-second recheck use the same mint-bound order',()=>{
 const {priorityPath}=require('./operator.cjs');
 assert.equal(priorityPath('abc','xyz'),'hz_priority?campaign=eq.abc&mint=eq.xyz&select=signer,signature,slot&order=position.asc&limit=100');
 assert.equal(priorityPath('abc','xyz',1),priorityPath('abc','xyz').replace('limit=100','limit=1'))
});
