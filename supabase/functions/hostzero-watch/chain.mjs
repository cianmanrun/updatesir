// Passive PumpSwap log sampler. Only read successful, confirmed swaps from the selected SOL pools.
// Shared wire format with stream.js. Tested for parity.
 const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',swap='pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
 const alpha='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 function addr(b){
  let v=0n,z=0,r='';
  for(const a of b)v=(v<<8n)+BigInt(a);
  while(v){r=alpha[Number(v%58n)]+r;v/=58n}
  while(z<b.length&&b[z]===0)z++;
  return '1'.repeat(z)+r
 }
 export function decode(value,m,solOnly=false){
  const {signature,err,logs}=value||{};
  if(err!==null||!/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)||!Array.isArray(logs)||(!solOnly&&!(m.usdSol>0)))return [];
  const out=[],stack=[];
  for(const [i,line] of logs.entries()){
   const invoke=/^Program (\w+) invoke \[(\d+)\]$/.exec(line);
   if(invoke){stack.length=Number(invoke[2])-1;stack.push(invoke[1]);continue}
   if(/^Program \w+ (success|failed)/.test(line)){stack.pop();continue}
   const id=stack.at(-1);
   if(!line.startsWith('Program data: ')||id!==pump&&id!==swap)continue;
   try{
    const b=Uint8Array.from(atob(line.slice(14)),c=>c.charCodeAt(0)),d=new DataView(b.buffer);
    const op=b.slice(0,8).join(','),u=p=>Number(d.getBigUint64(p,true));
    let buy,sol,qty,time,wallet;
    if(id===swap){
     buy=op==='103,244,82,31,44,245,119,119';
     if(!buy&&op!=='62,47,55,10,165,3,220,42'||b.length<184||addr(b.slice(120,152))!==m.pool)continue;
     wallet=addr(b.slice(152,184));sol=u(112)/1e9;qty=u(16)/1e6;time=u(8)*1000;
    }else{
     if(op!=='189,219,127,211,78,230,97,238'||b.length<97||addr(b.slice(8,40))!==m.mint||b[56]>1)continue;
     wallet=addr(b.slice(57,89));sol=u(40)/1e9;qty=u(48)/1e6;time=u(89)*1000;buy=b[56]===1;
    }
    const price=solOnly?null:sol*m.usdSol/qty;
    if(time>0&&sol>0&&qty>0&&(solOnly||Number.isFinite(price)))out.unshift({id:signature+':'+i,signature,buy,sol,price,wallet,time,market:m.mint,symbol:m.symbol,stream:true})
   }catch{}
  }
  return out
 }

const SOL='So11111111111111111111111111111111111111112';
export function asTrade(row){
 return {id:row.id,attributes:{block_timestamp:new Date(row.time).toISOString(),tx_hash:row.signature,tx_from_address:row.wallet,
  kind:row.buy?'buy':'sell',from_token_address:row.buy?SOL:row.market,to_token_address:row.buy?row.market:SOL,
  price_to_in_usd:row.buy?row.price:null,price_from_in_usd:row.buy?null:row.price,
  from_token_amount:row.buy?row.sol:null,to_token_amount:row.buy?null:row.sol}}
}
export async function sample(markets,interval=6800){
 const valid=markets.filter(m=>m.dex==='pumpswap'&&m.decimals===6&&m.usdSol>0);
 if(!valid.length)return [];
 return new Promise(resolve=>{
  const pending=new Map(),subs=new Map(),rows=new Map();
  const ws=new WebSocket('wss://solana-rpc.publicnode.com');
  let done=false;
  const finish=()=>{
   if(done)return;
   done=true;clearTimeout(timer);
   try{ws.close()}catch{}
   const samples=[];
   for(const [m,list] of rows){
    const distinct=new Set(list.map(x=>x.attributes.tx_from_address));
    if(distinct.size>=5)samples.push({market:m,rows:list})
   }
   resolve(samples.sort((a,b)=>b.rows.length-a.rows.length))
  };
  const timer=setTimeout(finish,interval);
  ws.onclose=finish;ws.onerror=finish;
  ws.onopen=()=>{
   if(done)return;
   valid.forEach((m,i)=>{
    pending.set(i+1,m);
    ws.send(JSON.stringify({jsonrpc:'2.0',id:i+1,method:'logsSubscribe',params:[{mentions:[m.pool]},{commitment:'confirmed'}]}))
   })
  };
  ws.onmessage=e=>{
   if(done)return;
   try{
    const msg=JSON.parse(e.data);
    if(pending.has(msg.id)&&Number.isInteger(msg.result)){subs.set(msg.result,pending.get(msg.id));return}
    const m=subs.get(msg.params?.subscription);
    if(!m||msg.method!=='logsNotification')return;
    const list=rows.get(m)||[];
    if(list.length>=100)return;
    for(const r of decode(msg.params.result.value,m)){
     if(r.time<=Date.now()+3000&&r.time>=Date.now()-60000)list.push(asTrade(r))
    }
    rows.set(m,list);
   }catch{}
  };
 })
}
