'use strict';
const HZ=(()=>{
 const base='https://api.geckoterminal.com/api/v2/networks/solana/';
 const mint=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x);
 const sig=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(x);
 const isSol='So11111111111111111111111111111111111111112';
 let retryAt=0;
 const pub=async path=>{
  const cache=await globalThis.caches?.open('hostzero-market-v1').catch(()=>null);
  const key=base+path;
  const hit=await cache?.match(key).catch(()=>null);
  if(hit&&Date.now()-Number(hit.headers.get('x-read'))<(path.endsWith('/trades')?28500:135000))return hit.json();
  if(Date.now()<retryAt)throw Error('Waiting for rate limit');
  const r=await fetch(base+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(r.status===429)retryAt=Date.now()+Math.max(60000,(Number(r.headers.get('retry-after'))||0)*1000);
  if(!r.ok)throw Error('Market feed HTTP '+r.status);
  const data=await r.json();
  if(cache){
   await cache.put(key,new Response(JSON.stringify(data),{headers:{'x-read':String(Date.now())}})).catch(()=>{});
   cache.keys().then(keys=>Promise.all(keys.slice(0,-18).map(k=>cache.delete(k)))).catch(()=>{});
  }
  return data;
 };
 function markets(data){
  const list=[],seen=new Set();
  const info=new Map(data.included?.filter(x=>x.type==='token').map(x=>[x.id,x.attributes]));
  for(const pool of data.data){
   const a=pool.attributes,t=info.get(pool.relationships.base_token.data.id);
   if(!t||!mint(t.address)||!mint(a.address)||seen.has(t.address)||pool.relationships.quote_token.data.id!=='solana_'+isSol)continue;
   const symbol=String(t.symbol).replace(/[^A-Za-z0-9._-]/g,'').slice(0,14);
   if(!symbol||/^sir$/i.test(symbol))continue;
   seen.add(t.address);
   list.push({pool:a.address,mint:t.address,symbol,image:/^https:\/\/assets\.geckoterminal\.com\/[a-zA-Z0-9/_.-]+$/.test(t.image_url)?t.image_url:'',price:+a.base_token_price_usd,cap:+a.market_cap_usd,fdv:+a.fdv_usd,volume:+a.volume_usd.h24,change:+a.price_change_percentage.h1,created:Date.parse(a.pool_created_at),tx:a.transactions});
  }
  return list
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
 return {mint,sig,pub,markets,parse,candles,budget,rollup};
})();
if(typeof module!=='undefined')module.exports=HZ;

