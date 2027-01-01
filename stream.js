'use strict';
const HZStream=(()=>{
 const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',swap='pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
 const alpha='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 function addr(b){
  let v=0n,z=0,r='';
  for(const a of b)v=(v<<8n)+BigInt(a);
  while(v){r=alpha[Number(v%58n)]+r;v/=58n}
  while(z<b.length&&b[z]===0)z++;
  return '1'.repeat(z)+r
 }
 function decode(value,m,solOnly=false){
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
 function merge(snapshot,streamed){
  const ids=new Set(snapshot.map(r=>r.signature));
  return [...streamed.filter(r=>!ids.has(r.signature)),...snapshot].sort((a,b)=>b.time-a.time).slice(0,300)
 }
 function watch(m,receive,change){
  let ws,stopped=false,retry,stall,backoff=1000;
  function open(){
   if(stopped)return;
   const sock=ws=new WebSocket('wss://solana-rpc.publicnode.com');
   const timeout=()=>{clearTimeout(stall);stall=setTimeout(()=>sock.close(),35000)};
   timeout();
   sock.onopen=()=>sock.send(JSON.stringify({jsonrpc:'2.0',id:1,method:'logsSubscribe',params:[{mentions:[m.pool]},{commitment:'confirmed'}]}));
   sock.onmessage=({data})=>{
    if(stopped||ws!==sock)return;
    timeout();
    const msg=JSON.parse(data);
    if(msg.error)return sock.close();
    if(msg.id===1&&Number.isInteger(msg.result)){backoff=1000;change(true);return}
    if(msg.method!=='logsNotification')return;
    const value=msg.params.result.value;
    if(value.err||!data.includes('Program data: '))return;
    const rows=decode(value,m);
    if(rows.length)receive(rows)
   };
   sock.onclose=()=>{
    if(stopped||ws!==sock)return;
    clearTimeout(stall);change(false);retry=setTimeout(open,backoff);backoff=Math.min(20000,backoff*2)
   }
  }
  open();
  return ()=>{stopped=true;clearTimeout(retry);clearTimeout(stall);ws?.close()}
 }
 return {decode,watch,merge}
})();
if(typeof module!=='undefined')module.exports=HZStream;
