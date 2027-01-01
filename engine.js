'use strict';
const HZ=(()=>{
 const base='https://api.geckoterminal.com/api/v2/networks/solana/';
 const mint=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x);
 const sig=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(x);
 const isSol='So11111111111111111111111111111111111111112';
 let retryAt=0;
 const pub=async path=>{
  const cache=await globalThis.caches?.open('hostzero-official-v3').catch(()=>null);
  const key=base+path;
  const hit=await cache?.match(key).catch(()=>null);
  if(hit&&Date.now()-Number(hit.headers.get('x-read'))<(path.endsWith('/trades')?3500:24000))return hit.json();
  if(Date.now()<retryAt)throw Error('Waiting for rate limit');
  const r=await fetch(base+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(r.status===429)retryAt=Date.now()+Math.max(60000,(Number(r.headers.get('retry-after'))||0)*1000);
  if(!r.ok)throw Error('Market feed HTTP '+r.status);
  const data=await r.json();
  if(cache&&data?.data?.length){
   await cache.put(key,new Response(JSON.stringify(data),{headers:{'x-read':String(Date.now())}})).catch(()=>{});
   cache.keys().then(keys=>Promise.all(keys.slice(0,-18).map(k=>cache.delete(k)))).catch(()=>{});
  }
  return data;
 };
 function official(data,expected){
  if(!mint(expected))return null;
  const pools=(data?.data||[]).filter(p=>p.relationships?.base_token?.data?.id==='solana_'+expected&&p.relationships?.quote_token?.data?.id==='solana_'+isSol&&mint(p.attributes?.address));
  const a=pools.sort((a,b)=>(+b.attributes.reserve_in_usd||0)-(+a.attributes.reserve_in_usd||0))[0]?.attributes;
  return a?{pool:a.address,usdSol:Number(a.quote_token_price_usd),mint:expected,symbol:'HostZero',price:+a.base_token_price_usd,cap:+a.market_cap_usd,fdv:+a.fdv_usd}:null
 }
 function dashboard(data,expected){
  if(data?.project!=='HostZero'||data.mint!==(expected||null))return null;
  const own=row=>row?.project==='HostZero'&&mint(row.mint)&&sig(row.signature);
  const official=row=>row?.mint===expected&&mint(expected)&&(!row.project||row.project==='HostZero');
  const entries=(key,check)=>Array.isArray(data[key])?data[key].filter(check):[];
  const launches=entries('launches',own),campaigns=entries('campaigns',own);
  const allowed=new Set(campaigns.map(r=>r.mint));
  return {launches,campaigns,metrics:mint(expected)?data.metrics:null,
   outcomes:entries('outcomes',r=>r?.project==='HostZero'&&allowed.has(r.mint)),
   decisions:entries('decisions',r=>official(r)&&mint(r.wallet)&&/^HZ\.\d+$/.test(r.agent)&&Number.isFinite(Date.parse(r.time))),
   events:entries('events',official),holders:entries('holders',official),
   history:entries('history',official),rewards:entries('rewards',official)}
 }
 function infections(events,expected){
  if(!mint(expected))return [];
  const map=new Map();
  for(const e of events){
   if(e.mint!==expected||!mint(e.wallet)||!sig(e.signature)||!['delivery','infection'].includes(e.kind)||e.finalized!==true)continue;
   const at=Date.parse(e.time);
   if(!Number.isFinite(at))continue;
   const previous=map.get(e.wallet);
   if(previous&&previous.at<=at)continue;
   const outcome=sig(e.purchaseSignature)&&e.purchaseSignature!==e.signature&&Date.parse(e.purchaseTime)>at?'bought':
    Number.isFinite(e.balance)&&e.balance>0?'holding':e.balance===0?'exited':'unknown';
   map.set(e.wallet,{...e,at,outcome,accepted:e.accepted===true&&mint(e.parent)&&e.parent!==e.wallet&&sig(e.acceptanceSignature)})
  }
  return [...map.values()].sort((a,b)=>b.at-a.at)
 }
 function parse(rows,market){
  const seen=new Set(),out=[];
  for(const {attributes:r,id} of rows){
   if(!r||!sig(r.tx_hash)||!mint(r.tx_from_address)||seen.has(id)||r.is_anomalous)continue;
   const buy=r.kind==='buy',time=Date.parse(r.block_timestamp);
   if((!buy&&r.kind!=='sell')||(buy?r.to_token_address:r.from_token_address)!==market.mint||(buy?r.from_token_address:r.to_token_address)!==isSol)continue;
   const price=Number(buy?r.price_to_in_usd:r.price_from_in_usd),sol=Number(buy?r.from_token_amount:r.to_token_amount);
   if(!(price>0&&sol>0&&Number.isFinite(price+sol+time)))continue;
   seen.add(id);out.push({id,time,buy,price,sol,wallet:r.tx_from_address,signature:r.tx_hash,market:market.mint,symbol:market.symbol});
  }
  return out.sort((a,b)=>b.time-a.time)
 }
 function candles(rows,seconds){
  const period=seconds*1000,map=new Map();
  for(const x of rows.slice().reverse()){
   const t=Math.floor(x.time/period)*period;
   if(!map.has(t))map.set(t,{t,o:x.price,h:x.price,l:x.price,c:x.price,b:0,s:0,n:0});
   const r=map.get(t);r.h=Math.max(r.h,x.price);r.l=Math.min(r.l,x.price);r.c=x.price;r[x.buy?'b':'s']+=x.sol;r.n++;
  }
  return Array.from(map.values())
 }
 function budget(sol,cost,share){
  if(!Number.isFinite(sol+cost+share)||sol<0||cost<=0||share<0||share>100)return null;
  const available=sol*share/100;
  return {available,other:sol-available,count:Math.floor(available/cost+1e-10)}
 }
 function rollup(rows){
  const wallets=new Map();let buys=0,sells=0;
  for(const r of rows){
   if(!wallets.has(r.wallet))wallets.set(r.wallet,{wallet:r.wallet,buys:0,sells:0,markets:new Set(),last:r.time,first:r.time});
   const w=wallets.get(r.wallet);
   w.markets.add(r.market);w.first=Math.min(w.first,r.time);w.last=Math.max(w.last,r.time);
   if(r.buy){buys+=r.sol;w.buys++}else{sells+=r.sol;w.sells++}
  }
  return {wallets:[...wallets.values()],buys,sells}
 }
 // Time axes use real UTC intervals. Gaps carry no fabricated prices or volumes.
 function windowed(points,period,count,now){
  const last=points.at(-1)?.t??Math.floor(now/period)*period;
  const byTime=new Map(points.map(p=>[p.t,p]));
  return Array.from({length:count},(_,i)=>{
   const t=last-(count-1-i)*period;
   return byTime.get(t)||{t}
  })
 }
 // Never reserve space before the first visible trade. Preserve gaps inside the sample.
 function fit(points,period,count,now){
  const bins=windowed(points,period,count,now);
  if(!points.length)return bins;
  const first=points.find(p=>p.t>=bins[0].t);
  return first?bins.slice(Math.round((first.t-bins[0].t)/period)):bins
 }
 // Keep a bounded local history for the chart; trade counters still use the latest feed only.
 function accumulate(old,rows,expected){
  const unique=new Map();
  for(const r of rows)if(r.market===expected){
   const items=unique.get(r.signature)||new Map();
   items.set(r.id,r);unique.set(r.signature,items)
  }
  const fresh=[...unique.values()].flatMap(group=>[...group.values()]);
  const merged=[...fresh,...old.filter(r=>r.market===expected&&!unique.has(r.signature))].sort((a,b)=>b.time-a.time);
  return merged.filter(r=>r.time>=merged[0].time-7200000).slice(0,6000)
 }
 function backupPair(pairs,expected){
  if(!mint(expected)||!Array.isArray(pairs))return null;
  const p=pairs.filter(r=>r?.chainId==='solana'&&['pumpswap','pumpfun'].includes(r.dexId)&&r.baseToken?.address===expected&&r.quoteToken?.address===isSol&&mint(r.pairAddress)&&+r.priceNative>0&&+r.priceUsd>0&&Number.isFinite(r.priceUsd/r.priceNative))
    .sort((a,b)=>(+b.liquidity?.usd||0)-(+a.liquidity?.usd||0))[0];
  return p?{pool:p.pairAddress,mint:expected,price:+p.priceUsd,usdSol:p.priceUsd/p.priceNative,symbol:'HostZero',cap:+p.marketCap||0,fdv:+p.fdv||0}:null
 }
 async function findMarket(expected){
  if(!mint(expected))return null;
  try{
   const m=official(await pub('tokens/'+expected+'/pools?include=base_token,quote_token'),expected);
   if(m)return m
  }catch{}
  const r=await fetch('https://api.dexscreener.com/token-pairs/v1/solana/'+expected,{signal:AbortSignal.timeout(5500),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Pool discovery delayed');
  return backupPair(await r.json(),expected)
 }
 return {fit,accumulate,backupPair,findMarket,mint,sig,pub,official,dashboard,infections,parse,candles,budget,rollup,windowed};
})();
if(typeof module!=='undefined')module.exports=HZ;

