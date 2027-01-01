const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),H=require('./engine.js');
const source=import('./supabase/functions/hostzero-watch/core.mjs');
const mint='A'.repeat(44),pool='B'.repeat(44),wallet='C'.repeat(44),sol='So11111111111111111111111111111111111111112',now=1800000000000;
const m={mint,pool,created:now-80000,symbol:'TEST'};
function swap(i,second,buy=true,amount=.06){
 return {id:String(i),attributes:{tx_hash:(i%9+1+'').repeat(88),tx_from_address:wallet,block_timestamp:new Date(now-second*1000).toISOString(),kind:buy?'buy':'sell',from_token_address:buy?sol:mint,to_token_address:buy?mint:sol,price_to_in_usd:1,price_from_in_usd:1,to_token_amount:amount,from_token_amount:amount}}
}
test('trim only leading unused intervals, preserve actual gaps and OHLC',()=>{
 const p=[{t:5000,c:2},{t:15000,c:3}];
 assert.deepEqual(H.fit(p,5000,38,now),[p[0],{t:10000},p[1]]);
 assert.equal(H.fit(p,5000,2,now).length,1);
 assert.equal(H.fit([],1000,70,now).length,70)
});
test('chart retains older history, keeps fills within a swap, isolates mints',()=>{
 const a={market:mint,time:now,signature:'A',id:1},b={...a,id:2},c={...a,time:now-1,signature:'C'};
 assert.deepEqual(H.accumulate([c,{...c,market:pool},a],[a,b],mint),[a,b,c])
});
test('discovery fallback rejects unrelated contracts and non-SOL pairs',()=>{
 const a={chainId:'solana',dexId:'pumpswap',pairAddress:pool,baseToken:{address:mint},quoteToken:{address:sol},priceNative:0.01,priceUsd:1};
 assert.equal(H.backupPair([a],mint).usdSol,100);
 assert.equal(H.backupPair([{...a,quoteToken:{address:wallet}},a],wallet),null)
});
test('12 worker rules match UI and exclude configured + preview mints',async()=>{
 const {assign,rules}=await source;
 const list=vm.runInNewContext(fs.readFileSync('observers.js','utf8')+'\nwatchRules');
 assert.equal(list.length,12);assert.deepEqual(JSON.parse(JSON.stringify(list)),rules.map(r=>r.slice(0,2)));
 const rows=Array.from({length:15},(_,i)=>({mint:String(i),symbol:String(i)}));
 const all=Object.values(assign({0:{rows}},new Map(),['1','3'],now));
 assert.equal(new Set(all.map(x=>x.mint)).size,12);
 assert.ok(!all.some(x=>['1','3'].includes(x.mint)))
});
test('classify unique wallets from valid pairs, exclude wash-through duplicate records',async()=>{
 const {observe}=await source,rows=[swap(1,50),swap(1,50),swap(2,25,false),swap(3,10)];
 const bad=swap(4,15);bad.attributes.to_token_address=pool;rows.push(bad);
 for(const n of [1,2,3,6,7,8,10,12]){
  const result=observe(n,m,rows,null,now);assert.equal(result.summary.count,1);assert.equal(result.evidence[0].b,2);assert.equal(result.evidence[0].s,1)
 }
 for(const n of [4,5,9,11])assert.equal(observe(n,m,rows,null,now).summary.count,0);
 assert.equal(observe(1,m,[bad,swap(1,3800)],null,now).summary.n,0)
});
test('holdout never leaks later purchases into the first-half rule',async()=>{
 const {observe}=await source;
 const rows=Array.from({length:20},(_,i)=>swap(i,20-i,i>=10));
 const report=observe(1,m,rows,null,now);
 assert.deepEqual(report.summary.test.other,[1,1]);assert.deepEqual(report.summary.test.matched,[0,0])
});
test('empty or late samples cannot manufacture highlights or deliveries',async()=>{
 const {observe}=await source;
 const result=observe(12,m,[swap(3,72)],{journal:Array(60).fill({})},now);
 assert.equal(result.summary.count,0);assert.equal(result.journal.length,60);
 assert.equal(observe(1,m,[],null,now).summary.line.length,0);
 assert.ok(!('delivery' in result))
});

test('rotation skips displayed mints even when only one observer gets fresh data',async()=>{
 const {assign}=await source;
 const rows=Array.from({length:25},(_,i)=>({mint:String(i),symbol:String(i)}));
 const prev=new Map(rows.slice(0,12).map((r,i)=>[i+1,{summary:{...r,start:now-91000,at:now-91000}}]));
 const picks=Object.values(assign({0:{rows}},prev,['12'],now));
 assert.equal(picks.length,12);
 assert.ok(picks.every(o=>Number(o.mint)>12));
 assert.equal(new Set(picks.map(o=>o.mint)).size,12);
 assert.equal(assign({},prev,[],now)[1].mint,'0');
 assert.equal(assign({0:{rows}},prev,[],now-2000)[1].mint,'0')
});

test('direct observation respects SOL denomination and matches frontend log decoder',async()=>{
 const {asTrade}=await import('./supabase/functions/hostzero-watch/chain.mjs');
 const {observe}=await source;
 const incoming=asTrade({id:'x',time:now,signature:'D'.repeat(88),wallet,market:mint,sol:.035,price:.1,buy:true});
 const outgoing=asTrade({id:'y',time:now-2000,signature:'E'.repeat(88),wallet,market:mint,sol:.025,price:.1,buy:false});
 const scan=observe(7,{...m,source:'chain'},[incoming,outgoing],null,now);
 assert.equal(scan.summary.source,'chain');assert.equal(scan.summary.count,1);
 assert.equal(scan.evidence[0].net,.01);
 const file=fs.readFileSync('stream.js','utf8').replaceAll('\r','');
 const decoder=file.slice(file.indexOf(' const pump='),file.indexOf(' function merge(')).trim();
 assert.ok(fs.readFileSync('supabase/functions/hostzero-watch/chain.mjs','utf8').replace('export function decode','function decode').replaceAll('\r','').includes(decoder))
});
