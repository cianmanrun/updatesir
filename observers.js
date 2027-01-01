'use strict';
// External markets never share a row store, subscription or transaction path with HostZero.
function makeWatch({cfg,esc,num,time,stamp,short,ext,link,addr,table,compact,events}) {
 const ids=Array.from({length:12},(_,i)=>i+1);
 const id=n=>'OBS.'+String(n).padStart(2,'0');
 let rules=[],data=new Map(),pageId=0,waiting=false,again=false,fault=false,loaded=false;
 let lastText='',localFilter='all',currentPage=0,query='',paused=false,serial=0;
 const valid=s=>s&&HZ.mint(s.mint)&&HZ.mint(s.pool)&&s.mint!==cfg.market&&Number.isFinite(s.at);
 const get=n=>valid(data.get(n)?.summary)?data.get(n).summary:null;
 const title=n=>rules[n-1]?.[0]||'observer';
 const rule=n=>rules[n-1]?.[1]||'';
 const amount=p=>p>0?'$'+Number(p.toPrecision(4)).toLocaleString('en-US',{maximumSignificantDigits:4}):'—';
 const late=m=>Date.now()-m.at>190000;
 const asset=m=>`<bdi>$${esc(m.symbol)}</bdi>`;
 const market=m=>ext('https://www.geckoterminal.com/solana/pools/'+m.pool,asset(m)+' / SOL');
 const token=m=>ext('https://solscan.io/token/'+m.mint,short(m.mint));
 const picture=m=>`<span class="obs-thumb" aria-hidden="true">${esc(m.symbol.slice(0,1))}${/^https:\/\/(assets\.geckoterminal\.com|coin-images\.coingecko\.com)\//.test(m.logo)?`<img src="${esc(m.logo)}" referrerpolicy="no-referrer" alt="">`:''}</span>`;
 document.addEventListener('error',e=>{if(e.target?.matches?.('.obs-thumb img'))e.target.remove()},true);
 // One read-only websocket for external pool activity. Confirmations and scans have separate clocks.
 const pulses=new Map();
 let socket=null,retry=null,subKey='',seqId=0,backoff=2500,paintTimer;
 function pulse(n,m){
  const event=pulses.get(m.pool);
  if(!event||event.time<Date.now()-60000)return 'inspect';
  return time(event.time)+' '+(event.buy?'buy ':'sell ')+Number(event.sol.toPrecision(3))+' SOL'
 }
 function stopSocket(){
  clearTimeout(retry);retry=null;clearTimeout(paintTimer);paintTimer=null;
  const old=socket;socket=null;subKey='';old?.close()
 }
 function paintStream(){
  paintTimer=null;
  for(const tag of document.querySelectorAll('[data-pulse]')){
   const n=+tag.dataset.pulse,m=get(n),f=m&&pulses.get(m.pool);
   if(!m)continue;
   const label=pulse(n,m);
   if(tag.id==='obs-pulse'){
    tag.innerHTML=label==='inspect'?'Listening for confirmed swaps…':ext('https://solscan.io/tx/'+f.signature,'Latest confirmed swap · '+label+' · verify')
   }else if(tag.textContent!==label)tag.textContent=label;
  }
 }
 function connect(){
  if(document.hidden||(!document.querySelector('#obs')&&!document.querySelector('#watch-detail'))||paused)return stopSocket();
  const list=(pageId?[pageId]:ids).map(get).filter(Boolean);
  const key=list.map(m=>m.pool).join(',');
  if(!key)return stopSocket();
  if(key===subKey&&(socket||retry))return;
  stopSocket();subKey=key;
  for(const k of pulses.keys())if(!list.some(m=>m.pool===k))pulses.delete(k);
  const requests=new Map(),subs=new Map(),ws=socket=new WebSocket('wss://solana-rpc.publicnode.com');
  ws.onopen=()=>{
   if(ws!==socket)return;
   for(const m of list){
    const id=++seqId;requests.set(id,m);
    ws.send(JSON.stringify({jsonrpc:'2.0',id,method:'logsSubscribe',params:[{mentions:[m.pool]},{commitment:'confirmed'}]}))
   }
  };
  ws.onmessage=({data:body})=>{
   if(ws!==socket)return;
   try{
    const msg=JSON.parse(body);
    if(requests.has(msg.id)&&Number.isInteger(msg.result)){
     subs.set(msg.result,requests.get(msg.id));backoff=2500;return
    }
    const m=subs.get(msg.params?.subscription);
    if(!m||msg.method!=='logsNotification')return;
    // Decode the SOL leg only. No invented dollar rate is published on the observer feed.
    const event=HZStream.decode(msg.params.result.value,m,true)[0];
    if(!event||event.time>Date.now()+30000||event.time<(pulses.get(m.pool)?.time||0))return;
    pulses.set(m.pool,{time:event.time,buy:event.buy,sol:event.sol,signature:event.signature});
    if(!paintTimer)paintTimer=setTimeout(paintStream,350)
   }catch{}
  };
  ws.onclose=()=>{
   if(socket!==ws)return;
   socket=null;retry=setTimeout(()=>{retry=null;connect()},backoff);backoff=Math.min(backoff*2,60000)
  }
 }
 function prices(m){
  const row=m.line.filter(p=>Number.isFinite(p)&&p>0);
  if(row.length<2)return `<span class="obs-none">${row.length?'one print':'no recent fills'}</span>`;
  const top=Math.max(...row),bottom=Math.min(...row),range=top-bottom;
  const y=p=>range?54-48*(p-bottom)/range:30;
  const coords=row.map((p,i)=>(i*140/(row.length-1)).toFixed(1)+','+y(p).toFixed(1));
  return `<svg viewBox="0 0 148 60" preserveAspectRatio="none" role="img" aria-label="Sampled USD fills, oldest first"><path d="M0 56H147 M0 30H147 M0 4H147" stroke="#292929" stroke-dasharray="2 4"/><polyline points="${coords.join(' ')}" fill="none" stroke="#eee" stroke-width="1.15" vector-effect="non-scaling-stroke"/><rect x="138" y="${y(row.at(-1))-2}" width="4" height="4" fill="white"/></svg>`
 }
 function dots(m){
  return `<div class="obs-dots" aria-label="Latest ${m.marks.length} distinct swap addresses">${Array.from(m.marks,x=>x==='1'?'<i>◆</i>':'<span>○</span>').join('')}</div>`
 }
 function tile(n){
  const m=get(n);
  const top=`<div class="obs-top"><b>${id(n)}</b><span>${esc(title(n))}</span><em>${m?m.count+' / '+m.n:'—'}</em></div>`;
  if(!m)return top+`<p class="obs-rule">${esc(rule(n))}</p><div class="obs-foot">${fault?'Feed delayed · retrying':loaded?'Awaiting pool sample':'Reading pool data…'}</div>`;
  return top+`<div class="obs-asset">${picture(m)}<strong>${asset(m)}</strong><span>${short(m.mint)}</span><b>${m.cap?'MC $'+compact(m.cap):m.fdv?'FDV $'+compact(m.fdv):'SOL pair'}</b></div>
    <div class="obs-plot"><div>${prices(m)}</div>${dots(m)}</div>
    <div class="obs-meta"><b>${m.source==='chain'?'≈ ':''}${amount(m.price)}</b><span>${m.count?'◆ '+short(m.last):m.n?'no match':'no wallets'}</span></div>
    <div class="obs-foot">${late(m)?'<em>stale</em> ':''}${time(m.at)} UTC <b data-pulse="${n}">${pulse(n,m)}</b></div>`
 }
 function summary(){
  const seen=ids.map(get).filter(Boolean),ready=seen.filter(m=>!late(m));
  return `<span><b>${ready.length}/12</b> recent scans</span><span>${fault?'<em>retrying feed</em>':seen.length?'last read '+time(Math.max(...seen.map(m=>m.at)))+' UTC':'waiting for scans'}</span>`
 }
 function board(){
  return `<section id="obs" class="obs"><div class="obs-heading"><b>Market observers</b><span>Pump markets · external tokens</span><span class="obs-count">${summary()}</span></div>
  <div class="obs-legend"><span><i>◆</i> matches rule</span><span>○ other wallet</span><span>line = sampled price</span><span>footer = scan UTC / latest live swap</span><span>matches / wallets</span>${link('watch','all scans')} ${link('docs/agents','method')}</div>
  <div class="obs-grid">${ids.map(n=>`<a class="obs-tile" data-observe="${n}" href="#/watch/${n}" title="${esc(rule(n))}">${tile(n)}</a>`).join('')}</div>
  <div class="obs-legend">External pools rotate in batches. ≈ uses a sampled SOL/USD quote. Only signed joins enter the ${link('decisions','delivery queue')}. A match can affect order. Only finalized deliveries count. ${ext('https://www.geckoterminal.com/','GeckoTerminal')}</div></section>`
 }
 const score=a=>a&&a[1]?a[0]+' / '+a[1]+' · '+num(100*a[0]/a[1])+'%':'—';
 function overview(){
  return `<div id="obs-table"><div class="obs-count">${summary()}</div>${table(['observer','rule','external pool','token','wallets','matches','checked UTC'],ids.map(n=>{
   const m=get(n);
   return [link('watch/'+n,id(n)),link('watch/'+n,esc(title(n))),...(m?[market(m),token(m),m.n,m.count,(late(m)?'stale ':'')+time(m.at)]:['—','—','—','—','—'])]
  }))}</div>`
 }
 function diagnostics(){
  return `<div id="obs-test"><h2>Do matches buy again?</h2><p>Each observer labels wallets in the first half of its trade sample. The second half tests whether the same address bought that external token after the split. Each fraction counts returning buyers / wallets. Different markets, overlapping scans and small samples limit comparisons.</p>
  ${table(['observer','sample','split UTC','matched','other wallets'],ids.map(n=>{
   const m=get(n),t=m?.test;
   return [link('watch/'+n,id(n)+' '+esc(title(n))),m?asset(m):'—',t?time(t.at):'short sample',score(t?.matched),score(t?.other)]
  }))}<p>These measurements are separate from the official seven-day results. ${link('docs/screening','HostZero delivery selection')}</p></div>`
 }
 function route(target,n){
  const one=ids.includes(n);pageId=one?n:0;
  localFilter='all';currentPage=0;query='';paused=false;
  const nav=`<p>${link('','terminal')} · ${link('HZ.0','coordinator')} · ${link('watch','observers')} · ${link('decisions','selection log')} · ${link('training','results')} · ${link('docs/agents','method')}</p>`;
  if(!one){
   target.innerHTML=`<div class="arch observatory">${nav}<div class="big">Market <em>observers</em></div><p>Twelve fixed rules inspect public swaps. A wallet can meet a rule without joining a campaign. These third-party pools are independent of the HostZero launchpad.</p>${overview()}${diagnostics()}</div>`;
  }else{
   target.innerHTML=`<div class="arch observatory">${nav}<div class="big">${id(n)} / <em>${esc(title(n))}</em></div>
    <p>${esc(rule(n))} Only swaps in the current sample count. ${link('decisions/'+n,'signed joins for this rule')}</p>
    <div class="actions">${ids.map(i=>link('watch/'+i,id(i),i===n?'obs-selected':'')).join(' ')}</div>
    <div id="watch-detail"></div>
    <div class="actions"><input type="search" id="obs-search" placeholder="Find a wallet or transaction" aria-label="Find wallet or transaction">
    <select id="obs-filter" aria-label="Filter observations"><option value="all">all wallets</option><option value="hit">matches</option><option value="other">other wallets</option></select>
    <button id="obs-lock">hold sample</button></div>
    <div id="obs-ledger"></div><h2>Scan history · UTC</h2><div id="obs-history"></div></div>`;
   const el=s=>target.querySelector(s);
   el('#obs-search').oninput=e=>{query=e.target.value.trim();currentPage=0;ledger()};
   el('#obs-filter').onchange=e=>{localFilter=e.target.value;currentPage=0;ledger()};
   el('#obs-lock').onclick=e=>{paused=!paused;e.target.textContent=paused?'resume updates':'hold sample';if(paused)stopSocket();else read()};
   detail()
  }
  read()
 }
 function ledger(){
  const el=document.querySelector('#obs-ledger'),rec=data.get(pageId);
  if(!el)return;
  const rows=(get(pageId)?rec.evidence||[]:[]).filter(w=>(localFilter==='all'||w.hit===(localFilter==='hit'))&&(!query||w.a.includes(query)||w.sig.includes(query)));
  const total=Math.max(1,Math.ceil(rows.length/20));currentPage=Math.min(currentPage,total-1);
  el.innerHTML=table(['last UTC','address','buy tx','sell tx','net SOL in','rule','last swap'],rows.slice(currentPage*20,currentPage*20+20).map(w=>[time(w.t),addr(w.a),w.b,w.s,Number(w.net.toPrecision(5)).toString(),w.hit?'<i>◆ match</i>':'○ other',ext('https://solscan.io/tx/'+w.sig,'verify')]))+
    `<div class="actions">${rows.length?rows.length+' wallets':'No matching wallets'} ${total>1?`<button id="prevScan" ${currentPage?'':'disabled'}>prev</button> ${currentPage+1} / ${total} <button id="nextScan" ${currentPage+1<total?'':'disabled'}>next</button>`:''}</div>`;
  if(total>1){
   el.querySelector('#prevScan').onclick=()=>{currentPage--;ledger()};
   el.querySelector('#nextScan').onclick=()=>{currentPage++;ledger()}
  }
 }
 function detail(){
  const box=document.querySelector('#watch-detail'),m=get(pageId),rec=data.get(pageId);
  if(!box||paused)return;
  if(!m){box.textContent=fault?'Feed delayed. Retrying automatically.':'Reading external market…';return}
  const hits=events(),delivered=new Set(hits.map(w=>w.wallet));
  const overlap=rec.evidence?.filter(w=>delivered.has(w.a)).length;
  const text=[pageId,m.at,rec.evidence?.length,fault,late(m),overlap].join('-');
  if(lastText===text&&box.querySelector('.obs-focus'))return;
  lastText=text;
  box.innerHTML=`<div id="obs-pulse" data-pulse="${pageId}"></div><div class="obs-focus"><div><h2>${picture(m)} ${market(m)} · ${token(m)}</h2><div class="obs-plot"><div>${prices(m)}</div>${dots(m)}</div>
    <p>${m.source==='chain'?'Solana · short sample · estimated USD ':'GeckoTerminal · '}${amount(m.price)} · ${m.count} matches / ${m.n} wallets · ${late(m)||fault?'<em>delayed</em> ':''}scan ${stamp(m.at)} UTC</p></div>
    <div><h2>How to read this scan</h2><p>Each mark represents one address, newest first, up to 96. <i>◆</i> meets this rule. ○ falls outside it. Price follows the sampled swaps from left to right.</p>
    <p>${m.n?time(m.from)+' – '+time(m.to)+' UTC · '+(overlap??'—')+' also in the confirmed HostZero ledger.':'No eligible swaps within the last hour.'} ${link('infections','check deliveries')}</p></div></div>`;
  ledger();
  document.querySelector('#obs-history').innerHTML=table(['scan UTC','source','external token','mint','wallets','matched','last USD'],(rec.journal||[]).filter(j=>HZ.mint(j.mint)).map(j=>[stamp(j.at),j.source==='chain'?'Solana':'index',asset(j),token(j),j.n,j.count,(j.source==='chain'?'≈ ':'')+amount(j.price)]))
 }
 function refresh(){
  if(paused&&document.querySelector('#watch-detail'))return;
  document.querySelectorAll('[data-observe]').forEach(a=>{
   const n=+a.dataset.observe,rev=get(n)?.at+'-'+late(get(n)||{})+'-'+fault;
   if(a.dataset.rev!==rev){a.innerHTML=tile(n);a.dataset.rev=rev}
  });
  const count=document.querySelector('#obs .obs-count');if(count)count.innerHTML=summary();
  for(const [s,f] of [['#obs-table',overview],['#obs-test',diagnostics]]){
   const root=document.querySelector(s);if(root){const old=root.querySelector('.scroll')?.scrollLeft;root.outerHTML=f();if(old)document.querySelector(s+' .scroll').scrollLeft=old}
  }
  detail();connect();paintStream()
 }
 async function read(){
  if(document.hidden||!cfg.endpoint||!document.querySelector('#obs,#obs-table,#obs-test,#watch-detail'))return;
  const n=document.querySelector('#watch-detail')?pageId:0;
  if(n&&paused)return;
  if(waiting){again=true;return}
  waiting=true;
  const seq=serial;
  try{
   const r=await fetch(cfg.endpoint+'/rest/v1/hz_observations?select=channel,summary'+(n?',evidence,journal&channel=eq.'+n:''),{headers:{apikey:cfg.reader},signal:AbortSignal.timeout(8500),credentials:'omit',cache:'no-store'});
   if(!r.ok)throw Error('observers');
   const result=await r.json();if(seq!==serial||n&&paused)return;
   for(const x of result)if(ids.includes(x.channel)&&valid(x.summary)){
    const prev=data.get(x.channel);
    if(!prev||prev.summary.at<=x.summary.at)data.set(x.channel,x)
   }
   loaded=true;fault=false
  }catch{fault=true}finally{waiting=false;refresh();if(again){again=false;read()}}
 }
 function init(methods){rules=methods;setInterval(read,10000);document.addEventListener('visibilitychange',()=>document.hidden?stopSocket():read());window.addEventListener('pagehide',stopSocket)}
 return {init,board,diagnostics,overview,route,read,refresh,reset(){stopSocket();paused=false;pageId=0;serial++}}
}


const watchRules=[
 [
  "first print",
  "The earliest swap in this sample was a buy. This does not establish wallet age."
 ],
 [
  "repeat buys",
  "Bought in at least two distinct transactions."
 ],
 [
  "small entries",
  "Bought, with no single buy above 0.1 SOL."
 ],
 [
  "large entries",
  "At least one buy of 1 SOL or more."
 ],
 [
  "buy only",
  "Bought in the sample without a visible sell."
 ],
 [
  "two-way",
  "Both bought and sold in this sample."
 ],
 [
  "returning",
  "A buy followed a sell in a later second."
 ],
 [
  "spaced buys",
  "Two buys at least 30 seconds apart."
 ],
 [
  "net inflow",
  "Spent at least 0.25 SOL more on buys than received from sells."
 ],
 [
  "early buys",
  "Bought within ten minutes of pool creation."
 ],
 [
  "varied size",
  "Largest buy at least twice the smallest across distinct buy transactions."
 ],
 [
  "recent buyers",
  "Bought in the minute preceding the scan."
 ]
];
