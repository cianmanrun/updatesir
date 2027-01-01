const sol='So11111111111111111111111111111111111111112';
const addr=x=>typeof x==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x);
export function discover(feed) {
 const tokens=new Map((feed.included||[]).filter(x=>x.type==='token').map(x=>[x.id,x.attributes]));
 const markets=[];
 for(const p of feed.data||[]){
  const a=p.attributes,r=p.relationships,id=r?.base_token?.data?.id,t=tokens.get(id);
  if(!addr(a?.address)||!addr(t?.address)||id!=='solana_'+t.address||r.quote_token?.data?.id!=='solana_'+sol||
     !['pumpswap','pump-fun','pumpfun'].includes(r.dex?.data?.id)||t.address===sol||!(+a.reserve_in_usd>0))continue;
  const img=t.image_url||'';
  markets.push({decimals:t.decimals,usdSol:+a.quote_token_price_usd||0,dex:r.dex.data.id,mint:t.address,pool:a.address,symbol:String(t.symbol||t.address.slice(0,6)).replace(/^\$/,'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,18),
   logo:/^https:\/\/(assets\.geckoterminal\.com|coin-images\.coingecko\.com)\//.test(img)?img.slice(0,260):'',
   cap:+a.market_cap_usd||0,fdv:+a.fdv_usd||0,created:Date.parse(a.pool_created_at)||null,tx:+a.transactions?.m5?.buys + +a.transactions?.m5?.sells||0});
 }
 return markets.sort((a,b)=>b.tx-a.tx);
}
export function assign(sources,prev,skip,now){
 // Reserve all visible mints, including peers outside this batch. A failed peer
 // refresh must never leave a duplicate on the live board.
 const used=new Set(skip),names=new Set(),picks={};
 const visible=new Set([...prev.values()].map(x=>x.summary?.mint));

 for(let i=1;i<=12;i++){
  const old=prev.get(i)?.summary;
  if(old?.mint && !used.has(old.mint)&&now-old.start<90000){picks[i]={...old,...[0,1,2].flatMap(k=>sources[k]?.rows||[]).find(x=>x.pool===old.pool&&x.mint===old.mint)};used.add(old.mint);names.add(old.symbol)}
 }
 const src=[0,1,2].map(i=>sources[i]?.rows||[]);
 for(let i=1;i<=12;i++){
  if(picks[i])continue;
  const k=(i-1)%3, options=[src[k],src[(k+1)%3],src[(k+2)%3]].flat().filter(o=>!used.has(o.mint));
  const prior=prev.get(i),old=prior?.summary;
  const recent=new Set((prior?.journal||[]).slice(0,4).map(r=>r.mint));
  const fresh=options.filter(o=>!visible.has(o.mint));
  const m=fresh.find(o=>!names.has(o.symbol)&&!recent.has(o.mint))||fresh.find(o=>!recent.has(o.mint))||fresh[0];
  if(m){picks[i]={...m,start:now};used.add(m.mint);names.add(m.symbol)}
  else if(old&&!used.has(old.mint)){picks[i]=old;used.add(old.mint);names.add(old.symbol)}
 }
 return picks;
}
export const rules=[
 ['first print','The earliest swap in this sample was a buy. This does not establish wallet age.', w=>w.firstBuy],
 ['repeat buys','Bought in at least two distinct transactions.', w=>w.buys>=2],
 ['small entries','Bought, with no single buy above 0.1 SOL.',w=>w.buys>0&&w.max<=.1],
 ['large entries','At least one buy of 1 SOL or more.',w=>w.max>=1],
 ['buy only','Bought in the sample without a visible sell.',w=>w.buys>0&&!w.sells],
 ['two-way','Both bought and sold in this sample.',w=>w.buys>0&&w.sells>0],
 ['returning','A buy followed a sell in a later second.',w=>w.returned],
 ['spaced buys','Two buys at least 30 seconds apart.',w=>w.end-w.start>=30000],
 ['net inflow','Spent at least 0.25 SOL more on buys than received from sells.',w=>w.spent-w.received>=.25],
 ['early buys','Bought within ten minutes of pool creation.',w=>w.early],
 ['varied size','Largest buy at least twice the smallest across distinct buy transactions.',w=>w.buys>=2&&w.max>=2*w.min],
 ['recent buyers','Bought in the minute preceding the scan.',w=>w.end>=w.now-60000]
];
export function observe(channel,m,rows,previous,now) {
 const seen=new Set(),trades=[];
 for(const item of rows){
  const r=item?.attributes,b=r?.kind==='buy';
  if(!r||r.is_anomalous||(!b&&r.kind!=='sell')||!addr(r.tx_from_address)||!(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(r.tx_hash))||
    r.from_token_address!==(b?sol:m.mint)||r.to_token_address!==(b?m.mint:sol))continue;
  const t=Date.parse(r.block_timestamp),q=+(b?r.from_token_amount:r.to_token_amount),price=+(b?r.price_to_in_usd:r.price_from_in_usd);
  if(!(q>0&&price>0&&Number.isFinite(t+q+price)&&t<=now+5000&&t>=now-3600000))continue;
  const key=item.id||r.tx_hash+':'+b;
  if(seen.has(key))continue;
  seen.add(key);trades.push({t,q,price:+price.toPrecision(7),b,a:r.tx_from_address,s:r.tx_hash});
 }
 trades.sort((a,b)=>a.t-b.t);
 const evaluate=(sample,now)=>{
 const map=new Map();
 for(const f of sample){
  const w=map.get(f.a)||{a:f.a,now,buys:0,sells:0,spent:0,received:0,max:0,min:Infinity,firstBuy:f.b,start:Infinity,end:0,b:new Set(),s:new Set()};
  w.t=f.t;w.sig=f.s;
  if(f.b){
   w.b.add(f.s);w.buys=w.b.size;w.spent+=f.q; w.max=Math.max(w.max,f.q);w.min=Math.min(w.min,f.q);
   w.start=Math.min(w.start,f.t);w.end=f.t;w.early||=!!m.created&&f.t>=m.created&&f.t-m.created<=600000;
   w.returned||=f.t>w.firstSell;
  }else{w.s.add(f.s);w.sells=w.s.size;w.received+=f.q;w.firstSell??=f.t}
  map.set(f.a,w);
 }
 return [...map.values()].sort((a,b)=>b.t-a.t).map(w=>({a:w.a,t:w.t,b:w.buys,s:w.sells,net:+(w.spent-w.received).toPrecision(6),sig:w.sig,hit:!!rules[channel-1][2](w)}));
 };
 const evidence=evaluate(trades,now);
 // Chronological holdout. Use only the first part to label wallets, then score later buys.
 const split=trades[Math.floor(trades.length/2)]?.t;
 const before=trades.filter(f=>f.t<split);
 const after=new Set(trades.filter(f=>f.t>=split&&f.b).map(f=>f.a));
 let test=null;
 if(before.length>=8&&trades.length-before.length>=8){
  const seen=evaluate(before,split);
  const cohort=hit=>{const set=seen.filter(w=>w.hit===hit);return [set.filter(w=>after.has(w.a)).length,set.length]};
  test={at:split,matched:cohort(true),other:cohort(false)};
 }
 const count=evidence.filter(w=>w.hit).length,last=trades.at(-1);
 const {mint,pool,symbol,logo,cap,fdv,start,created}=m;
 const summary={source:m.source||"index",mint,pool,symbol,logo,cap,fdv,start,created,test,at:now,n:evidence.length,count,from:trades[0]?.t,to:last?.t,price:last?.price,
   marks:evidence.slice(0,96).map(x=>+x.hit).join(''),line:trades.filter((_,i)=>i===trades.length-1||i%Math.ceil(trades.length/48)===0).map(x=>x.price),
   last:evidence.find(x=>x.hit)?.a||evidence[0]?.a};
 const journal=[{source:summary.source,at:now,mint,symbol,test,n:evidence.length,count,price:last?.price},...(previous?.journal||[])].slice(0,60);
 return {channel,summary,journal,evidence,checked_at:new Date(now).toISOString()};
}
