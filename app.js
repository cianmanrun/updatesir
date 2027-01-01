(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const page=$('#page'),red='#ff4136',gray='#929292',white='#ececec';
const num=x=>Number(x).toLocaleString('en-US',{maximumFractionDigits:2});

const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));

const link=(k,t,c='')=>`<a class="${c}" href="#/${k}">${t}</a>`;
const opts=(a,x)=>a.map((v,i)=>`<option value="${i}" ${i===x?'selected':''}>${esc(v)}</option>`).join('');
const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
let stop=[],view='',part='',sub='';
function reset(){for(const fn of stop)fn();stop=[];}
function read(key){
 try{
  const records=JSON.parse(localStorage.getItem('hostzero.v1.'+key)||'[]');
  if(!Array.isArray(records))return [];
  return records.filter(r=>{
   if(!r||typeof r!=='object')return false;
   return typeof r.date==='string'&&typeof r.name==='string'&&Object.values(r).every(v=>typeof v==='string')&&(!r.image||/^data:image\/(png|jpeg|webp);base64,/.test(r.image));
  });
 }catch{return []}
}
function save(key,value){try{localStorage.setItem('hostzero.v1.'+key,JSON.stringify(value));return true}catch{return false}}
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function canvas(el,draw){
 const ctx=el.getContext('2d');
 function paint(){
  const {width:w,height:h}=el.getBoundingClientRect();if(!w||!h)return;
  const d=window.devicePixelRatio||1;
  el.width=Math.round(w*d);el.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
  ctx.font='12px monospace';ctx.textBaseline='middle';draw(ctx,w,h);
 }
 const obs=new ResizeObserver(paint);obs.observe(el);stop.push(()=>obs.disconnect());paint();return paint;
}
function line(c,x,y,a,b,color='#363636'){c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
function text(c,s,x,y,ink=gray,align='left'){c.fillStyle=ink;c.textAlign=align;c.fillText(s,x,y)}
const state={list:[],index:0,period:5,error:'',busy:false,record:null,updated:0};
const cfg={...window.HOSTZERO};
if('caches' in window)caches.delete('hostzero-market-v1').catch(()=>{});
const compact=n=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>'$'+(+n).toLocaleString('en-US',{maximumSignificantDigits:5});
const short=a=>a.slice(0,5)+'…'+a.slice(-4);
const time=t=>new Date(t).toISOString().slice(11,19);
const stamp=t=>new Date(t).toISOString().replace('T',' ').slice(0,19);
const ext=(url,t)=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+t+'</a>';
const tx=r=>ext('https://solscan.io/tx/'+r.signature,time(r.time));
const addr=a=>ext('https://solscan.io/account/'+a,short(a));
const icon=()=>'<span class="badge"><img src="guest.png" alt=""></span>';
const all=()=>state.list.flatMap(m=>m.rows||[]).sort((a,b)=>b.time-a.time);
const focused=()=>state.list[state.index];
const watch=makeWatch({cfg,esc,num,time,stamp,short,ext,link,addr,table,compact,events:infectionRows});
watch.init(watchRules);
const periodButtons=()=>[1,5,15,60].map(n=>`<button data-tf="${n}" class="${state.period===n?'on':''}">${n===60?'1m':n+'s'}</button>`).join('');
let update=()=>{};
const channels=['overview','net flow','repeat buyers','active wallets','swaps','USD price','buy volume','sell volume'];
const units=['','SOL','wallets','wallets','fills','USD','SOL','SOL'];
const descriptions=['Wallet connections to the official GUEST pool.','Buy volume minus sell volume, measured in SOL.','Distinct wallets with at least two buy fills in the window.','Distinct addresses observed on either side of a swap.','Number of individual swap fills in the window.','Last observed execution price in USD.','SOL spent acquiring GUEST.','SOL received selling GUEST.'];
function metrics(rows){
 const {wallets,buys,sells}=HZ.rollup(rows);
 return [wallets.length,buys-sells,wallets.filter(w=>w.buys>1).length,wallets.length,rows.length,rows[0]?.price,buys,sells];
}
function value(i,n){return n==null?'—':i===5?usd(n):[1,6,7].includes(i)?sol(n)+' SOL':num(n)}
let cycle=0,feedMode='trades',primary='price';
function applyConfig(row){
 const test=!row.mint&&HZ.mint(row.preview_mint)?row.preview_mint:'';
 const next=row.mint||test,changed=(cfg.market||'')!==next||(cfg.preview||'')!==test;
 cfg.preview=test;cfg.market=next;
 cfg.x=row.handle||'';cfg.mint=row.mint||'';
 const el=$('#ca');
 el.innerHTML=next?`<span>${test?'TEST ':''}CA: </span><button id="copyMint" title="${next}" aria-label="Copy full contract address">${short(next)} copy</button>`:'CA: <b>TBA</b>';
 if(next){
  const btn=$('#copyMint');
  btn.onclick=async()=>{try{await navigator.clipboard.writeText(next);btn.textContent='copied';setTimeout(()=>btn.textContent=short(next)+' copy',1400)}catch{window.prompt('GUEST mint',next)}}
 }
 $('#social').innerHTML=/^[A-Za-z0-9_]{1,15}$/.test(cfg.x)?ext('https://x.com/'+cfg.x,'X'):'X: <b>TBA</b>';
 if(!changed)return;
 let notice=$('#preview-mode');
 if(test){
  if(!notice){notice=document.createElement('div');notice.id='preview-mode';notice.className='arch';page.before(notice)}
  notice.innerHTML=`<em>TEST MARKET</em> · ${ext('https://solscan.io/token/'+test,test)} · Real swaps. Official campaign inactive.`
 }else notice?.remove();
 logState.q='';logState.filter='all';logState.page=0;
 stopTrades();cycle++;Object.assign(state,{list:[],record:null,error:'',busy:false,updated:0,index:0});
 filters.query='';filters.side='all';filters.web=null;filters.multi=false;
 sourceRecord=null;snapshot=null;activation=null;operatorStatus=null;statusRead=0;state.record=merged();primary='price';
 if(!['ads','launch'].includes(view)||part==='all')render();
 clearTimeout(activationTimer);if(next){pull();if(!test){loadBook();checkActivation()}}
}
function receive(payload){
 const data=HZ.dashboard(payload,cfg.mint);
 if(!data&&payload)return;
 if(!sourceRecord&&!data)return;
 sourceRecord=data;state.record=merged();refreshViews();
}
function infectionRows(){
 return HZ.infections(state.record?.events||[],cfg.mint)
}
const states={all:'all',bought:'bought more',exited:'exited',holding:'still holding',unknown:'unresolved'};
const logState={q:'',filter:'all',page:0,sort:'latest'};
let refreshLedger;
const outcomeLabel=r=>states[r.outcome]||states.unknown;
const eventTime=r=>Number.isFinite(r.at)?stamp(r.at):'—';
const receipt=r=>ext('https://solscan.io/tx/'+r.signature,'verify');
const walletLink=a=>link('w/'+a,short(a));
function infections(){
 page.innerHTML=`<div class="arch infection-page"><div class="big" id="infection-title"></div>
 <p>One wallet counts once, at its first confirmed GUEST delivery. Look up an address to see why it was selected and what happened next. ${link('docs/infections','counting rules')}</p>
 <div class="archive-tools"><input id="ins-q" type="search" placeholder="Search wallet, signature, agent or reason" aria-label="Search infection records"><select id="ins-sort" aria-label="Order by"><option value="latest">newest first</option><option value="old">oldest first</option><option value="generation">generation</option></select>
 <button id="ins-dl">export JSON</button></div>
 <div class="filterline" id="outcomes"></div>
 <div id="inbox"></div><div class="actions" id="pages"></div>
 <div class="research"><section><h2>01 / Delivery</h2>Open the Solana receipt to check the mint, destination and amount. A transfer alone does not make the recipient an active host.</section>
 <section><h2>02 / Response</h2>Look for a later purchase, a transfer out or a remaining balance. Missing follow-up data stays unresolved.</section>
 <section><h2>03 / Next generation</h2>Only a recorded invitation and acceptance can link two wallets. ${link('web','Explore wallet activity')} · ${link('training','compare outcomes')}</section></div></div>`;
 const q=$('#ins-q'),sort=$('#ins-sort');
 q.value=logState.q;sort.value=logState.sort;
 function draw(){
  const rows=infectionRows(),counts=Object.fromEntries(Object.keys(states).map(k=>[k,k==='all'?rows.length:rows.filter(r=>r.outcome===k).length]));
  $('#infection-title').innerHTML=`<em>${num(counts.all)} infected</em> · ${num(counts.bought)} bought more · ${num(counts.exited)} exited · ${num(counts.holding)} holding`;
  $('#outcomes').innerHTML=Object.entries(states).map(([k,t])=>`<button data-outcome="${k}" aria-pressed="${k===logState.filter}">${t} ${counts[k]}</button>`).join('');
  $$('[data-outcome]').forEach(b=>b.onclick=()=>{logState.filter=b.dataset.outcome;logState.page=0;draw()});
  const query=logState.q.trim().toLowerCase();
  const match=rows.filter(r=>(logState.filter==='all'||logState.filter===r.outcome)&&[r.wallet,r.signature,r.agent,r.reason,r.parent].join(' ').toLowerCase().includes(query));
  if(logState.sort==='old')match.reverse();
  if(logState.sort==='generation')match.sort((a,b)=>(a.generation??Infinity)-(b.generation??Infinity));
  const pages=Math.ceil(match.length/25);
  logState.page=Math.max(0,Math.min(logState.page,pages-1));
  $('#inbox').innerHTML=table(['first delivery · UTC','wallet','generation','agent','outcome','selection reason','transaction'],match.slice(logState.page*25,logState.page*25+25).map(r=>[eventTime(r),walletLink(r.wallet),esc(r.generation??'—'),esc(r.agent||'—'),'<em>'+outcomeLabel(r)+'</em>',esc(r.reason||'—'),receipt(r)]))+(match.length?'':`<p class="quiet">${rows.length?'No matches. Try another address or filter.':'No confirmed GUEST deliveries recorded.'}</p>`);
  $('#pages').innerHTML=pages>1?`<button id="prev" ${logState.page?'':'disabled'}>previous</button> ${logState.page+1} / ${pages} <button id="next" ${logState.page+1<pages?'':'disabled'}>next</button>`:'';
  if(pages>1){$('#prev').onclick=()=>{logState.page--;draw()};$('#next').onclick=()=>{logState.page++;draw()}}
  $('#ins-dl').disabled=!match.length;$('#ins-dl').onclick=()=>download('GUEST-infections',match)
 }
 q.oninput=()=>{logState.q=q.value;logState.page=0;draw()};sort.onchange=()=>{logState.sort=sort.value;logState.page=0;draw()};
 refreshLedger=draw;stop.push(()=>{refreshLedger=null});draw()
}
function wallet(){
 const rows=infectionRows(),events=(state.record?.events||[]).filter(x=>x.finalized===true&&x.wallet===part&&HZ.sig(x.signature));
 const hit=rows.find(x=>x.wallet===part),children=rows.filter(x=>x.parent===part&&x.accepted===true);
 const swaps=all().filter(x=>x.wallet===part);
 if(!HZ.mint(part)||(!events.length&&!swaps.length&&!children.length)){page.innerHTML=`<p>No verified GUEST history for this address. ${link('infections','all infections')}</p>`;return}
 page.innerHTML=`<div class="arch"><div class="big">Wallet / ${addr(part)}</div><p>${esc(part)}</p>
 <div class="research"><section><h2>First delivery</h2>${hit?eventTime(hit)+' · '+receipt(hit):'No delivery recorded.'}</section>
 <section><h2>Selected by</h2>${esc(hit?.agent||'—')} · ${esc(hit?.reason||'No selection note.')}</section>
 <section><h2>Outcome</h2>${hit?outcomeLabel(hit):'—'}${hit?.outcome==='bought'?' · '+ext('https://solscan.io/tx/'+hit.purchaseSignature,'purchase proof'):''} · ${num(children.length)} confirmed children</section></div>
 <p>${link('decisions','selection log & rules')}</p><h2>Branch</h2><p>${hit?.accepted===true&&HZ.mint(hit.parent)?walletLink(hit.parent)+' → ':''}<b>${short(part)}</b> ${children.length?' → '+children.map(c=>walletLink(c.wallet)).join(' · '):''}</p>
 <h2>Events</h2>${table(['event','generation','agent','transaction'],events.map(r=>[esc(r.kind),esc(r.generation??'—'),esc(r.agent||'—'),receipt(r)]))}
 ${hit&&book.some(x=>x.signature===(hit.receiptId||hit.signature))?'<h2>Check subsequent activity</h2><div class="actions"><input id="later" aria-label="Purchase signature" placeholder="optional Pump buy signature"><button id="verifybuy">check finalized balance & proof</button></div><p id="follow-result" role="status"></p>':''}
 <h2>Recent swaps</h2>${ledgerRows(swaps)}<p>${link('infections','all infections')} · ${link('web/'+part,'wallet map')}</p></div>`;
 if($('#verifybuy'))$('#verifybuy').onclick=async()=>{
  const output=$('#follow-result'),purchase=$('#later').value.trim();
  output.textContent='Checking finalized records…';
  try{
   const sdk=await chain();
   const obs=await sdk.api({action:'follow',delivery:hit.receiptId||hit.signature,purchase:purchase||undefined});
   await loadBook();
   if($('#follow-result'))$('#follow-result').textContent='Balance checked at slot '+num(obs.slot)+(obs.purchase?' · purchase verified.':'.')
  }catch(e){output.textContent=failure(e)}
 }
}
function infectionFeed(){
 const list=infectionRows();
 return table(['UTC','recipient','agent','outcome','proof'],list.slice(0,24).map(r=>[Number.isFinite(r.at)?time(r.at):'—',walletLink(r.wallet),esc(r.agent||'—'),outcomeLabel(r),receipt(r)]))
}
const captions=['overview','buy SOL − sell SOL','two or more buy fills','distinct addresses','buys + sells','latest execution','SOL spent','SOL received'];
function drawPath(el){
 const rows=infectionRows();
 const roots=rows.filter(r=>r.accepted===true&&HZ.mint(r.parent));
 const lookup=new Map(roots.map(r=>[r.wallet,r.parent]));
 let points=[];

 const paint=canvas(el,(c,w,h)=>{
  const cy=h*.49,small=w<450;
  points=[];c.font=(small?'10':'12')+'px monospace';
  text(c,'ACCEPTED INVITATIONS',7,14,gray);
  text(c,num(roots.length)+' edges',w-8,14,red,'right');
  if(roots.length){
   const wallets=[...new Set(roots.flatMap(r=>[r.parent,r.wallet]))].slice(0,90);
   const byId=new Map();
   wallets.forEach((id,i)=>{let r=Math.sqrt((i+.5)/wallets.length),a=2.4*i;
    const p={id,x:w*(.5+.45*r*Math.cos(a)),y:cy+(h*.40-16)*r*Math.sin(a)};
    points.push(p);byId.set(id,p)});
   for(const p of points){const a=byId.get(lookup.get(p.id));if(a)line(c,a.x,a.y,p.x,p.y,'#aaa')}
   for(const p of points){c.fillStyle=lookup.has(p.id)?red:white;c.fillRect(p.x-4,p.y-4,8,8);if(wallets.length<12)text(c,p.id.slice(0,5),p.x,p.y+14,gray,'center')}
   text(c,'select a wallet to inspect its path',8,h-10,gray);return
  }
  text(c,'No accepted invitations yet',w/2,h*.5,gray,'center');
  text(c,'open infections',8,h-10,white);
 });

 el.onclick=e=>{const p=points.find(a=>Math.hypot(e.offsetX-a.x,e.offsetY-a.y)<10);location.hash=p?'/w/'+p.id:'/infections'}
}
function annotations(c,bins,x,top,bottom){
 const hits=new Map(),period=state.period*1000;
 for(const r of infectionRows()){
  const i=Math.floor((r.at-bins[0].t)/period);
  if(i>=0&&i<bins.length)hits.set(i,(hits.get(i)||0)+1)
 }
 for(const [i,count] of hits){const p=x(i);line(c,p,top,p,bottom,'#8c2727');text(c,'◆'+count,p,top+5,red,'center')}
}
function header(){
 const rows=all(),stats=rows.length?metrics(rows):[];
 const tabs=[['','GUEST'],...channels.map((_,i)=>['G.'+i,'G.'+i+' <em>'+(stats.length?value(i,stats[i]):'')+'</em>'])];
 const right=[['watch','observers'],['trades','trades'],['web','web'],['archive','archive'],['training','training']];
 const nav=[['','terminal'],['infections','infections'],['holders','holders'],['rewards','rewards'],['launch','launchpad'],['ads','campaigns'],['how','how it works'],['docs','docs'],['self','self-portrait']];
 const sec=({official:'ads',c:'ads',w:'infections',pad:'launch',terms:'docs',privacy:'docs'})[view];
 const section=typeof sec==='string'?sec:(nav.find(x=>x[0]===view)?.[0]||'');
 const group=({infections:[['infections','all infections'],['archive','event archive'],['training','results'],['web','wallet map']],launch:[['launch','+ launch a coin'],['pad','all coins'],['launch/drafts','my drafts']],ads:[['official','official campaign'],['ads','+ run a campaign'],['ads/all','all campaigns'],['ads/drafts','my plans']],docs:[['docs','docs'],['terms','terms'],['privacy','privacy']],holders:[['holders','holders'],['holders/chart','growth'],['holders/lookup','wallet lookup']]})[section];
 const key=view+((['ads','launch','holders'].includes(view)&&part)?'/'+(part==='edit'?'drafts':part):'');
 const build=a=>a.map(([k,t])=>link(k,t,k===key?'on':'')).join('');
 $('#secs').innerHTML=nav.map(([k,t])=>link(k,t,k===section?'on':'')).join('');
 const tb=$('#tabs'),old=tb.firstElementChild?.scrollLeft||0;
 tb.hidden=!!section&&!group;
 tb.innerHTML=group?'<div>'+build(group)+'</div>':'<div>'+build(tabs)+'<span class="fill"></span>'+build(right)+'</div>';
 tb.firstChild.scrollLeft=old;
 const active=$('#tabs .on');
 if(active&&(active.getBoundingClientRect().right>innerWidth||active.getBoundingClientRect().left<0))tb.firstChild.scrollLeft=active.offsetLeft-40;
 $$('#tabs .on,#secs .on').forEach(a=>a.setAttribute('aria-current','page'));
 document.title='GUEST'+(view?' · '+(group?.find(x=>x[0]===key)?.[1]||view.slice(0,20)):'');
}
function poolUrl(m){return 'https://www.geckoterminal.com/solana/pools/'+m.pool}
let socketEnd,streaming=false,paintTimer;
function stopTrades(){
 socketEnd?.();socketEnd=null;streaming=false;clearTimeout(paintTimer);paintTimer=0
}
function watchTrades(m){
 if(socketEnd||!m?.usdSol||document.hidden)return;
 socketEnd=HZStream.watch(m,rows=>{
  if(focused()!==m)return;
  m.rows=HZStream.merge(m.rows,rows);rememberMarket(m,rows);
  if(paintTimer)return;
  paintTimer=setTimeout(()=>{paintTimer=0;if(focused()===m&&!document.hidden){header();update()}},200)
 },connected=>{
  streaming=connected;
  const tag=$('#market-mode');if(tag)tag.textContent=connected?'live':'sync'
 })
}
function rememberMarket(m,rows){
  m.history=HZ.accumulate(m.history||[],rows,m.mint)
}
async function loadTape(m,token){
  try{
   const response=await fetch(cfg.endpoint+'/rest/v1/hz_chart?channel=eq.official&mint=eq.'+m.mint+'&pool=eq.'+m.pool+'&select=fills,checked_at',{headers:{apikey:cfg.reader},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
   if(!response.ok||token!==cycle||focused()!==m)return;
   const tape=(await response.json())[0],age=Date.now()-Date.parse(tape?.checked_at);
   if(!(age>=-30000&&age<600000)||token!==cycle||focused()!==m)return;
   const fills=HZ.parse(tape.fills,m);
   if(!fills.length)return;
   // Backfill only past the earliest trade already held. Never replace newer rows with the cached sample.
   const older=fills.filter(f=>!m.history?.length||f.time<m.history.at(-1).time);
   if(!older.length)return;
   rememberMarket(m,older);m.rows=HZStream.merge(m.rows,older);header();update()
  }catch{}
}
async function pull(){
 if(state.busy||document.hidden)return;
 state.busy=true;const token=cycle;
 try{
  const now=Date.now();
  if(cfg.api)fetch(cfg.api+'/v1/dashboard',{signal:AbortSignal.timeout(8000),cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(token===cycle)receive(d)}).catch(()=>{});
  if(!HZ.mint(cfg.market))return;
  if(!focused()||now-state.updated>65000){
   const match=await HZ.findMarket(cfg.market);
   if(token!==cycle)return;
   if(!match){stopTrades();state.list=[];state.error='Waiting for a verified SOL pool.';return}
   if(cfg.preview)match.symbol='TEST';const previous=focused();
   if(previous?.pool===match.pool)Object.assign(previous,match);
   else{stopTrades();state.list=[{...match,rows:[]}]}
   state.updated=now;
  }
  const m=focused();
  watchTrades(m);
  if(!m.tapeRead||(!m.rows.length&&now-m.tapeRead>30000)){m.tapeRead=now;loadTape(m,token)}
  if(m.lastPull&&now-m.lastPull<(streaming?29000:13000))return;
  m.lastPull=now;
  const response=await HZ.pub('pools/'+m.pool+'/trades');
  if(token!==cycle)return;
  const snapshotRows=HZ.parse(response.data,m);rememberMarket(m,snapshotRows);m.rows=HZStream.merge(snapshotRows,m.rows.filter(r=>r.stream));state.error='';state.record=merged();observe();
 }catch{if(token===cycle)state.error=streaming?'Indexed history delayed · listening for confirmed swaps.':'GUEST feed delayed. Retrying automatically.'}
 finally{if(token===cycle){state.busy=false;if(HZ.mint(cfg.market)){header();update()}}}
}
function emptyClock(paint,ms){
 let tick=Math.floor(Date.now()/ms);
 const timer=setInterval(()=>{
  const now=Math.floor(Date.now()/ms);
  if(document.hidden||tick===now)return;
  tick=now;paint()
 },Math.min(ms,5000));
 stop.push(()=>clearInterval(timer))
}
function drawBars(el,m){
 let pointer=null;
 const paint=canvas(el,(c,w,h)=>{
  const narrow=w<510,period=state.period*1000,rows=m?.history?.length?m.history:m?.rows||[];
  c.font=narrow?'10px monospace':'11px monospace';
  const pad=6,r=w-(narrow?79:104),top=29,bottom=h-22,priceEnd=top+(bottom-top)*.69;
  const bins=HZ.fit(HZ.candles(rows,state.period),period,Math.max(12,Math.floor((r-pad)/9)),Date.now());
  const step=(r-pad)/bins.length,x=i=>pad+(i+.5)*step,bars=bins.filter(b=>b.n);
  el.dataset.bars=String(bars.length);el.dataset.bins=String(bins.length);el.dataset.first=String(bins.findIndex(b=>b.n));const hi=Math.max(...bars.map(b=>b.h)),lo=Math.min(...bars.map(b=>b.l));
  const margin=Math.max((hi-lo)*.12,hi*.0001),upper=hi+margin,lower=Math.max(0,lo-margin),range=upper-lower;
  const y=v=>top+(upper-v)/range*(priceEnd-top);
  const peak=Math.max(0,...bars.map(b=>b.b+b.s)),volH=bottom-priceEnd-20;
  const price=v=>Number(v.toPrecision(6)).toString();
  const mark=i=>{const xx=x(i);line(c,xx,top,xx,bottom,'#1d1d1d');text(c,time(bins[i].t),xx,h-9,'#a6a6a6',i===bins.length-1?'right':'center')};
  const gap=Math.ceil(80/step);
  for(let i=bins.length-1;i>=Math.ceil(25/step);i-=gap)mark(i);
  for(let i=0;i<=4;i++){
   const yy=top+(priceEnd-top)*i/4;
   line(c,pad,yy,r,yy,'#252525');line(c,r,yy,r+4,yy,'#555');
   text(c,bars.length?price(upper-i*range/4):'—',r+8,yy,'#aaa')
  }
  line(c,r,top,r,bottom,'#383838');line(c,pad,bottom,r,bottom,'#383838');
  text(c,'USD',r+8,12,gray);text(c,'UTC',r+8,h-9,gray);
  text(c,'VOL · SOL',pad,priceEnd+11,gray);text(c,peak?sol(peak):'—',r+8,bottom-volH,gray);
  const hover=pointer?Math.floor((pointer.x-pad)/step):-1;
  const current=bins[hover]||bins.at(-1);
  let caption=['o','h','l','c'].map(k=>k.toUpperCase()+' '+(current.n?price(current[k]):'—')).join('   ');
  if(c.measureText(caption).width>r-pad)caption=time(current.t)+' UTC  C '+(current.n?price(current.c):'—');
  text(c,caption,pad,12,white);
  if(current.n)text(c,sol(current.b+current.s)+'  ·  '+current.n+' swaps',pad+73,priceEnd+11,white);
  bins.forEach((b,i)=>{
   if(!b.n)return;
   const xx=x(i),bw=Math.min(26,Math.max(2,Math.floor(step*.64))),col=b.c>=b.o?'#efefef':red;
   line(c,xx,y(b.h),xx,y(b.l),col);c.fillStyle=col;c.fillRect(xx-bw/2,Math.min(y(b.o),y(b.c)),bw,Math.max(1.5,Math.abs(y(b.o)-y(b.c))));
   if(peak){
    c.fillStyle='#888';c.fillRect(xx-bw/2,bottom,bw,-(b.b+b.s)/peak*volH);
    c.fillStyle=red;c.fillRect(xx-bw/2,bottom,bw,-b.s/peak*volH)
   }
  });
  annotations(c,bins,x,top,priceEnd);
  if(bins[hover]){
   const xx=x(hover),yy=Math.max(top,Math.min(priceEnd,pointer.y));
   c.setLineDash([3,4]);line(c,xx,top,xx,bottom,'#9b9b9b');line(c,pad,yy,r,yy,'#666');c.setLineDash([]);
   const stampX=Math.max(34,Math.min(xx,r-30));
   c.fillStyle=white;c.fillRect(stampX-30,h-18,60,18);text(c,time(current.t),stampX,h-9,'#000','center');
   if(bars.length){c.fillStyle=white;c.fillRect(r,yy-8,w-r,16);text(c,price(upper-(yy-top)*range/(priceEnd-top)),r+4,yy,'#000')}
  }
 });
 if(!m?.rows?.length)emptyClock(paint,state.period*1000);
 el.onpointermove=e=>{pointer={x:e.offsetX,y:e.offsetY};paint()};
 el.onpointerleave=()=>{pointer=null;paint()};
 stop.push(()=>{el.onpointermove=el.onpointerleave=null})
}
function ledgerRows(rows,wide=false){
 return table(wide?['time UTC','wallet','side','coin','SOL','USD price','source']:['time UTC','trade','SOL','USD price','wallet'],rows.map(r=>[tx(r),...(wide?[addr(r.wallet)]:[]),r.buy?'<b>buy</b>':'<em>sell</em>',...(wide?[icon(state.list.find(m=>m.mint===r.market))+r.symbol]:[]),sol(r.sol),usd(r.price),wide?ext('https://solscan.io/tx/'+r.signature,'Solscan'):addr(r.wallet)]))
}
function banner(){
 return `<p class="d note">${state.error||(!HZ.mint(cfg.market)?'$GUEST / SOL · awaiting official mint':!all().length?'Waiting for GUEST swaps.':(cfg.preview?'Test':'$GUEST')+' / SOL · latest swaps · UTC · '+ext(poolUrl(focused()),'GeckoTerminal'))}</p>`
}
function live(draw){
 let unload=()=>{};
 update=()=>{
  const focusCard=page.querySelector('[data-observe]:focus');
  if(page.querySelector('input:focus,select:focus')&&page.querySelector('#ledger tbody tr,#list tbody tr'))return;
  const pos=[...page.querySelectorAll('.scroll')].map(x=>[x.scrollTop,x.scrollLeft]);
  unload();const at=stop.length;
  draw();if(focusCard?.isConnected)focusCard.focus({preventScroll:true});const ends=stop.splice(at);unload=()=>ends.forEach(f=>f());
  $$('#page .scroll').forEach((el,i)=>{if(pos[i]){el.scrollTop=pos[i][0];el.scrollLeft=pos[i][1]}});
 };
 stop.push(()=>{unload();update=()=>{}});update()
}
function charts(m){
 const hits=infectionRows(),fills=m?.rows||[];
 return `<div class="chart"><div class="cap">${icon()}<b>${cfg.preview?'TEST':'$GUEST'}<span class="pair-quote"> / SOL</span></b> <span id="market-mode" class="d">${streaming?'live':'sync'}</span>
 <span class="tf"><button data-chart="price" class="${primary==='price'?'on':''}">price</button><button data-chart="map" class="${primary==='map'?'on':''}">paths</button></span>
 <span class="tf periods">${periodButtons()}</span><span class="e hide">${m?.price?usd(m.rows[0]?.price||m.price) :'— USD'}</span></div>
 <div class="cv"><canvas id="market" aria-label="GUEST price and infection markers"></canvas><canvas id="spread" aria-label="GUEST transmission paths"></canvas></div></div>
 <div class="feed"><div class="cap"><span class="tf"><button data-log="trades" class="${feedMode==='trades'?'on':''}">trades</button><button data-log="infections" class="${feedMode==='infections'?'on':''}">infections</button></span><span class="e">${link(feedMode,'view all')}</span></div>
 <div class="rows">${feedMode==='infections'?infectionFeed():ledgerRows(fills.slice(0,40))}${(feedMode==='infections'?!hits.length:!fills.length)?`<div class="book-empty"><span>${feedMode==='infections'?'No confirmed deliveries':'No indexed trades'}</span></div>`:''}</div></div>`
}
function mount(m){
 const chart=$('#market'),spread=$('#spread');let end;
 function paint(){
  if(end)end();const at=stop.length;
  chart.hidden=primary!=='price';spread.hidden=!chart.hidden;
  if(chart.hidden)drawPath(spread);else drawBars(chart,m);
  const callbacks=stop.splice(at);end=()=>callbacks.forEach(f=>f());
  $$('[data-chart]').forEach(b=>b.classList.toggle('on',b.dataset.chart===primary));
  $$('[data-tf]').forEach(b=>b.classList.toggle('on',primary==='price'&&state.period===+b.dataset.tf))
 }
 paint();stop.push(()=>end());
 $$('[data-chart]').forEach(b=>b.onclick=()=>{primary=b.dataset.chart;paint()});
 $$('[data-tf]').forEach(b=>b.onclick=()=>{state.period=+b.dataset.tf;primary='price';paint()});
 $$('[data-log]').forEach(b=>b.onclick=()=>{feedMode=b.dataset.log;update()})
}

function series(rows){
 const groups=new Map();
 for(const row of rows){
  const key=Math.floor(row.time/5000)*5000;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row)
 }
 return Array.from(groups,([t,r])=>({t,values:metrics(r)})).reverse()
}
function trace(el,points,index){
 const paint=canvas(el,(c,w,h)=>{
  const left=7,right=w-(w>400?92:60),top=10,base=h-22;
  c.font=w>400?'11px monospace':'10px monospace';
  const buckets=HZ.fit(points,5000,Math.max(8,Math.floor((right-left)/7)),Date.now());
  const seen=buckets.filter(p=>p.values),values=seen.map(p=>p.values[index]);
  const hi=Math.max(...values),lo=Math.min(...values);
  const max=index===5?hi+(hi-lo||hi*.002)*.12:Math.max(hi,hi===0&&lo===0?1:0);
  const min=index===5?lo-(hi-lo||hi*.002)*.12:Math.min(lo,0);
  const range=max-min||1;
  const x=i=>left+(right-left)*(i+.5)/buckets.length,y=v=>base-(v-min)/range*(base-top);
  const ticks=Math.max(2,Math.floor((right-left)/85)+1);
  for(let i=0;i<ticks;i++){
   const k=Math.round(i*(buckets.length-1)/(ticks-1)),xx=x(k);
   line(c,xx,top,xx,base,'#242424');
   text(c,time(buckets[k].t),xx,h-9,'#929292',!i?'left':i===ticks-1?'right':'center')
  }
  const label=v=>index===5?Number(v.toPrecision(w>400?6:3)).toString():compact(v);
  for(let j=0;j<=3;j++){
   const yy=top+(base-top)*j/3;
   line(c,left,yy,right,yy,j===3?'#383838':'#222');
   if(!seen.length||j===0||j===3)text(c,seen.length?label(min+range*(1-j/3)):'—',right+5,yy,gray)
  }
  line(c,right,top,right,base,'#383838');
  if(!seen.length)return;
  let prev;
  buckets.forEach((p,k)=>{
   if(!p.values){prev=null;return}
   const v=p.values[index],xx=x(k),yy=y(v);
   if(index===5){
    if(prev)line(c,prev[0],prev[1],xx,yy,white);
    prev=[xx,yy]
   }else{
    c.fillStyle=v<0||index===7?'#a63128':'#666';
    c.fillRect(xx-2,y(0),4,yy-y(0));
   }
   c.fillStyle=v<0||index===7?red:white;c.fillRect(xx-2,yy-1,4,2)
  })
 });
 if(!points.length)emptyClock(paint,5000)
}
let activation=null,activationTimer;
const operatorAddress='Xo1rnEWc3QUXxDqEwPLJNYja4dEqBEc7V8ZZ6yyz2KE';
let operatorStatus=null,statusRead=0;
async function readOperator(){
 const root=officialRoot();
 if(!root||document.hidden||Date.now()-statusRead<9000)return;
 statusRead=Date.now();
 if($('#operator-status')&&operatorStatus&&Date.now()-operatorStatus.stamp>=150000)$('#operator-status').innerHTML=operatorPanel();
 try{
  const res=await fetch(cfg.endpoint+'/rest/v1/hz_operator?mint=eq.'+root.mint+'&select=report',{headers:{apikey:cfg.reader},cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!res.ok)return;
  const data=(await res.json())[0]?.report;
  if(data?.campaign!==root.signature||officialRoot()?.signature!==root.signature)return;
  operatorStatus=data;
  if($('#operator-status'))$('#operator-status').innerHTML=operatorPanel();
  if($('#net-claims'))$('#net-claims').textContent=sol(data.claimed/1e9)+' SOL'
  if($('.ops-strip'))$('.ops-strip').outerHTML=coordinatorStrip(infectionRows())
 }catch{}
}
function operatorPanel(){
 const d=operatorStatus;
 const current=d&&Date.now()-d.stamp<150000;
 const money=n=>Number.isSafeInteger(n)?sol(n/1e9)+' SOL':'—';
 return `<h2>Automated deliveries · ${addr(operatorAddress)}</h2><p>1 token per enrolled wallet. New stock is purchased with collected fees when the queue needs it. A transfer counts only after finalization.</p>
 <p>${current?esc(d.phase):d?'Operator update delayed':'Waiting for the first operator report'}${d?' · '+stamp(d.stamp)+' UTC':''}</p>
 ${d?`<p>Net claims · ${money(d.claimed)}　Available to claim · ${money(d.available)}　Operating costs & purchases · ${money(d.spent)}　Inventory · ${esc(decimals(d.inventory||'0',6))}</p>
 ${table(['recent activity','net SOL change','proof'],(d.records||[]).filter(r=>HZ.sig(r.sig)).map(r=>[esc(r.kind),money(r.delta),ext('https://solscan.io/tx/'+r.sig,'verify')]))}`:''}`
}
const officialRoot=()=>cfg.mint&&book.find(r=>r.mint===cfg.mint&&r.kind==='campaign'&&r.metadata?.external===true);
const selection=makeSelection({cfg,link,ext,esc,short,addr,stamp,table,watch,root:officialRoot});
async function checkActivation(){
 clearTimeout(activationTimer);
 const mint=cfg.mint;
 if(!mint||officialRoot())return;
 try{
  const res=await fetch(cfg.endpoint+'/rest/v1/hz_activation?channel=eq.official&select=mint,phase,detail,signature',{headers:{apikey:cfg.reader},cache:'no-store',signal:AbortSignal.timeout(5500)});
  if(!res.ok)throw Error();
  const [row]=await res.json();
  if(mint!==cfg.mint||row?.mint!==mint)return;
  if(row.signature)loadBook();
  if(activation?.phase!==row.phase||activation?.detail!==row.detail){
   activation=row;
   if(view==='official'||view==='')refreshViews()
  }
 }catch{}finally{
  if(mint===cfg.mint&&!officialRoot())activationTimer=setTimeout(checkActivation,document.hidden?15000:activation?.phase==='retry'?9000:3200)
 }
}
function officialStatus(){
 if(!cfg.mint)return 'The official invitation opens after the Pump mint is verified.';
 return esc(registryError||activation?.detail||(activation?.signature?'Loading the invitation tree…':'Verifying the Pump launch on Solana…'))
}
function official(){
 const r=officialRoot();
 if(r){detail(r.signature);return}
 page.innerHTML=`<div class="arch"><h1>GUEST · official campaign</h1><p role="status">${officialStatus()}</p>
 <p>${cfg.mint?addr(cfg.mint)+' · '+ext('https://pump.fun/coin/'+cfg.mint,'pump.fun'):'CA · TBA'}</p>
 <div class="research"><section><h2>01 / Join</h2>Accept an invitation with your Solana wallet. Network fees apply.</section>
 <section><h2>02 / Receive</h2>Only signed joins enter the queue. A recent signal can affect order. ${link('decisions','See how the queue works.')} Only confirmed deliveries count as infections. Joining does not guarantee a payout.</section>
 <section><h2>03 / Invite</h2>Share your own link and follow verified branches and later buys.</section></div>
 <p>${link('infections','confirmed infections')} · ${link('ads/all','campaigns')} · ${link('launch','launch a coin')}</p></div>`
}
function coordinatorStrip(hits){
 const d=operatorStatus, synced=d&&Date.now()-d.stamp<150000;
 const money=v=>Number.isSafeInteger(v)?sol(v/1e9)+' SOL':'—';
 return `<div class="ops-strip">${link('G.0','<b>G.0</b> coordinator')}<span>${!cfg.mint?'awaiting official mint':!synced?'awaiting operator update':esc(d.phase)}</span>
 <span>queue <b>${synced?d.queued??'—':'—'}</b></span><span>stock <b>${synced&&d.inventory?esc(decimals(d.inventory,6)):'—'}</b></span>
 <span>spent <b>${money(d?.spent)}</b></span><span>delivered <b>${hits.length}</b></span>${link('decisions','selection log')} ${link('rewards','fee ledger')}</div>`
}
function home(){
 const board=$('#obs'),expanded=$('.obs-signals')?.open??false;
 const market=focused(),rows=all(),points=series(rows),stats=points.at(-1)?.values||[],d=state.record?.metrics||{};
 const hits=infectionRows(),count=k=>hits.filter(r=>r.outcome===k).length;
 page.innerHTML=`<div class="home terminal">
 <header><div><div class="big inf1"><em>One token.</em> How far can it spread?</div>
 <div class="inf2 d">${link('infections',num(hits.length)+(hits.length===1?' wallet infected':' wallets infected'),'headline')} · <b>${count('bought')}</b> bought more · ${link('rewards','creator rewards')} · net claims <b id="net-claims">${operatorStatus?sol(operatorStatus.claimed/1e9):'—'} SOL</b></div>
 <p class="d">Follow each invitation, delivery and purchase across Solana. ${link('how','how it works')}</p>
 <div class="official-link">${link('official',officialRoot()?'Join GUEST':'Official campaign')} · ${officialRoot()?ext('https://solscan.io/tx/'+officialRoot().signature,'verified Pump launch'):officialStatus()}</div></div>
 <div class="price"><span>avg. delivery fee　${link('docs/money','details')}</span><b>${esc(d.costSol??'—')} SOL</b><span>joined wallets　${link('holders','holders')}</span><b>${esc(d.hosts??'—')}</b><span>market cap</span><b>${market?.cap?'$'+compact(market.cap):'— USD'}</b></div></header>
 ${charts(market)}
 ${coordinatorStrip(hits)}
 ${board?'<div id="obs-placeholder"></div>':watch.board()}
 <details class="obs-signals" ${expanded?'open':''}><summary>GUEST signals · 7 charts · 5s windows</summary>
 <div class="key d"><b>GUEST signals</b> · 5s windows　<em>◆</em> confirmed delivery　<span class="e">${link('pad','project launches')} · ${link('web','wallet map')}</span></div>
 <div class="wins scan"><a class="win" href="#/G.0"><div class="h"><b>G.0</b> coordinator <em>network</em></div>
 <div class="brief"><b>Follow the first wallet.</b><p>Verified deliveries　<em>${hits.length}</em><br>Still holding　${count('holding')}<br>Exited　${count('exited')}</p></div>
 <div class="foot">selection log <b>inspect</b></div></a>
 ${channels.slice(1).map((title,j)=>`<a class="win" href="#/G.${j+1}"><div class="h"><b>G.${j+1}</b><span class="cut1">${title}</span><em>${stats.length?value(j+1,stats[j+1]):'— '+units[j+1]}</em></div>
 <div class="poolpick"><span class="str"><b>${cfg.preview?'TEST':'$GUEST'} / SOL</b><span>5s · UTC</span></span>
 <canvas data-metric="${j+1}" aria-label="GUEST ${title}"></canvas></div>
 <div class="foot">${captions[j+1]}<b>inspect</b></div></a>`).join('')}</div></details></div>${banner()}`;
 if(board)$('#obs-placeholder').replaceWith(board);
 mount(market);$$('[data-metric]').forEach(el=>trace(el,points,+el.dataset.metric))
}

const sol=x=>Number(x.toPrecision(4)).toString();
function trades(){
 const rows=all();
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(rows.length)} GUEST swaps</em> on Solana</div>${banner()}
 <div class="actions"><input id="query" type="search" placeholder="wallet, ticker, mint or signature" aria-label="search trades"><select id="side" aria-label="side"><option>all</option><option>buy</option><option>sell</option></select><button id="export">export JSON</button><span id="count"></span></div><div id="ledger"></div></div>`;
 const run=()=>{const q=$('#query').value.toLowerCase(),f=$('#side').value;const found=rows.filter(r=>(f==='all'||(r.buy?'buy':'sell')===f)&&[r.wallet,r.symbol,r.market,r.signature].some(v=>v.toLowerCase().includes(q)));$('#count').textContent=found.length+' matches';$('#ledger').innerHTML=ledgerRows(found,true);$('#export').onclick=()=>download('GUEST-swaps',found)};
 $('#query').value=filters.query;$('#side').value=filters.side;
 $('#query').oninput=e=>{filters.query=e.target.value;run()};$('#side').onchange=e=>{filters.side=e.target.value;run()};run()
}
const filters={query:'',side:'all'};
const policies=[
 ['Coordinator','Review confirmed deliveries, group distinct wallets and compare outcomes.'],
 ['Order flow','Compare SOL spent buying with SOL received selling. A positive number means observed buys were larger.'],
 ['Returning buyers','Group purchases by wallet. Two fills qualify for this signal, but a single routed order can produce both.'],
 ['Wallet activity','Count each signer once in a five-second interval, regardless of the number of fills.'],
 ['Swap activity','Count buy and sell fills independently. Multiple fills can share a Solana signature.'],
 ['Execution price','Read the last USD execution price within each interval. Empty intervals do not create candles.'],
 ['Buy volume','Sum the SOL spent in purchases of the official token. Transfers and creator rewards are excluded.'],
 ['Sell volume','Sum the SOL received from sales of the official token. A transfer to another wallet is not a sale.']
];
function agentLog(i){
 const checks=(state.record?.decisions||[]).filter(r=>i===0||r.agent==='G.'+i),delivery=infectionRows().filter(r=>!i||r.agent==='G.'+i);
 return `<div class="decision"><div class="actions"><b>${i?'G.'+i:'All agents'} / selection record</b>
 <span>${checks.length} reviews · <em>${delivery.length} infected</em> · ${delivery.filter(r=>r.outcome==='bought').length} bought more</span>${link('infections','inspect deliveries')}</div>
 ${table(['reviewed UTC','agent','wallet','decision','reason','proof'],checks.map(r=>[stamp(Date.parse(r.time)),esc(r.agent),addr(r.wallet),esc(r.decision),esc(r.reason),HZ.sig(r.signature)?receipt(r):'—']))}
 ${checks.length?'':'<p class="d">No selection records published for this signal.</p>'}</div>`
}
function coordinator(){
 const hits=infectionRows(),groups=channels.slice(1).map((c,j)=>{
  const id='G.'+(j+1),rec=hits.filter(h=>h.agent===id);
  return [link(id,id),c,num(rec.length),num(rec.filter(h=>h.outcome==='bought').length),num(rec.filter(h=>h.outcome==='holding').length)]
 });
 page.innerHTML=`<div class="arch"><div class="big"><em>G.0</em> / coordinator</div><p>${policies[0][1]} ${link('training','review performance')}</p>
 <div class="hz-split"><div>${table(['window','signal','infected','bought more','holding'],groups)}</div>
 <div class="detail"><h2>How a wallet enters the count</h2><p>1. A wallet signs an invitation.</p><p>2. The latest eligible observer match is saved at enrollment. Unmatched wallets stay in the queue.</p><p>3. The first confirmed delivery adds the wallet. Later buys and exits change its outcome.</p>${link('infections','all infections')} · ${link('archive','event archive')}</div></div>
 <h2>Dispatch order</h2>${selection.block('queue')}<p>${link('decisions','selection log & enrollment proof')}</p>
 ${agentLog(0)}<h2>External markets</h2><p>These 12 observers never enroll wallets. ${link('watch','scan results')}</p>${watch.overview()}<div id="operator-status">${operatorPanel()}</div></div>`
}


function agent(i){
 if(!i)return coordinator();
 const m=focused(),rows=all(),points=series(rows);
 page.innerHTML=`<div class="arch"><div class="big">${icon()} <em>G.${i}</em> · GUEST / ${channels[i]}</div>
 <p>${policies[i][1]} Each point covers five seconds. ${link('docs/agents','measurement rules')}</p>
 <div class="hz-split"><div><div class="graph"><canvas id="trace" aria-label="GUEST activity"></canvas></div>
 <p>Latest ${' · ' + (points.length?value(i,points.at(-1).values[i]):'Awaiting swaps')} · ${link('trades','inspect swaps')}</p></div>
 <div id="list">${table(['interval UTC',channels[i]],points.slice().reverse().map(p=>[time(p.t),value(i,p.values[i])]))}</div></div>
 ${agentLog(i)}<h2>GUEST wallet activity</h2>${table(['wallet','first seen UTC','last seen UTC','buys','sells','explore'],HZ.rollup(rows).wallets.map(w=>[addr(w.wallet),time(w.first),time(w.last),w.buys,w.sells,link('web/'+w.wallet,'connections')]))}${banner()}</div>`;
 trace($('#trace'),points,i)
}
function web(){
 const rows=all(),list=HZ.rollup(rows).wallets.sort((a,b)=>b.buys+b.sells-a.buys-a.sells);
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(list.length)} wallets</em> trading GUEST</div>
 <p>Each line connects a wallet to the GUEST pool. Gold marks repeat buyers. ${link('archive','event archive')}</p>
 <div class="actions"><input id="lookup" type="search" aria-label="wallet search" placeholder="find a wallet"><button id="multi">repeat buyers</button><button id="every">all wallets</button><span id="total"></span></div>
 <div class="hz-split"><div class="graph tall"><canvas id="web" aria-label="GUEST wallet map"></canvas></div><div id="list"></div></div>${banner()}</div>`;
 const q=$('#lookup');q.value=filters.web??(HZ.mint(part)?part:'');
 let subset=[],points=[];
 const el=$('#web'),paint=canvas(el,(c,w,h)=>{
  const positions=new Map(state.list.map((m,i)=>[m.mint,[w/2,(i+1)*h/(state.list.length+1)]]));
  if(!rows.length){
   text(c,'GUEST / wallet map',w/2,h*.63,white,'center');
   text(c,'Awaiting the first trading wallet',w/2,h*.63+24,gray,'center')
  }
  const visible=subset.slice(0,200);
  points=visible.map((n,i)=>{
   const a=i*2.399963,r=.14+.34*Math.sqrt((i+1)/visible.length);
   const x=w*(.5+r*Math.cos(a)),y=h*(.5+r*Math.sin(a));
   n.markets.forEach(k=>line(c,x,y,...positions.get(k),n.buys>1?'#aa3228':'#333'));return {n,x,y}
  });
  for(const {n,x,y} of points){c.fillStyle=n.buys>1?'#ffce00':'#ccc';c.fillRect(x-2,y-2,4,4)}
  state.list.forEach(m=>{const [x,y]=positions.get(m.mint);c.fillStyle='#000';c.fillRect(x-50,y-9,100,18);text(c,"GUEST",x,y,red,'center')})
 });
 function run(){
  subset=list.filter(n=>(!filters.multi||n.buys>1)&&n.wallet.toLowerCase().includes(q.value.toLowerCase()));
  $('#total').textContent=subset.length+' matches · first 200 plotted';
  $('#list').innerHTML=table(['wallet','last swap UTC','buys','sells'],subset.map(n=>[addr(n.wallet),time(n.last),n.buys,n.sells]));paint()
 }
 el.onclick=e=>{const n=points.find(p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)<7);if(n){q.value=n.n.wallet;run()}};
 q.oninput=()=>{filters.web=q.value;run()};$('#multi').onclick=()=>{filters.multi=true;run()};$('#every').onclick=()=>{q.value=filters.web='';filters.multi=false;run()};run()
}
function training(){
 const report=state.list.filter(m=>m.rows.length).map((m,i)=>{const {wallets,buys,sells}=HZ.rollup(m.rows),buyers=wallets.filter(w=>w.buys),repeat=buyers.filter(w=>w.buys>1);
 return [link('G.2',icon(m)+'GUEST'),num(buyers.length),repeat.length,buyers.length?num(repeat.length*100/buyers.length)+'%':'—',num(buys),num(sells),num(buys-sells)]});
 page.innerHTML=`<div class="arch"><div class="big">Which buyers <em>come back?</em></div>
 <p>${link('decisions','selection log')} · Review repeat purchases in the latest GUEST swaps. One wallet can place multiple orders in a single transaction.</p>
 ${table(['pool','buyers','repeat','share','buy SOL','sell SOL','net SOL'],report)}
 <div class="hz-split"><div><h2>How to read the results</h2><p>Repeat share counts wallets with two or more buy fills divided by wallets with at least one buy fill. An active wallet can be automated.</p><p>For GUEST campaigns, the meaningful test is whether a delivered token leads to a voluntary purchase. This table covers the official mint only.</p>${link('docs/training','measurement rules')}</div>
 <div><h2>Campaign outcomes</h2>${table(['campaign','delivered','verified later buys'],(state.record?.outcomes||[]).map(r=>[esc(r.name),esc(r.delivered),esc(r.repeat)]))}${!state.record?.outcomes?.length?'<p>No verified results.</p>':''}</div></div>${selection.block('scores')}${watch.diagnostics()}${banner()}</div>`
}

function drafts(type){
 const plans=read(type),coin=type==='launch';
 page.innerHTML=`<div class="arch"><div class="big">Your ${coin?'coin drafts':'campaign plans'}</div><p>Only saved in this browser. ${link(type,coin?'prepare another coin':'plan a campaign')}</p><div id="items"></div></div>`;
 $('#items').innerHTML=plans.length?table(['saved','name','audience','actions'],plans.map((r,i)=>[esc(r.date.slice(0,10)),esc(r.name),esc(r.audience),`<button data-edit="${i}">edit</button> <button data-dl="${i}">export</button> <button data-del="${i}">delete</button>`])):'<p class="d">No saved drafts yet.</p>';
 $$('[data-edit]').forEach(el=>el.onclick=()=>location.hash='/'+type+'/edit/'+el.dataset.edit);
 $$('[data-dl]').forEach(el=>el.onclick=()=>download('GUEST-'+type,plans[el.dataset.dl]));
 $$('[data-del]').forEach(el=>el.onclick=()=>{if(confirm('Delete this draft from this browser?')){plans.splice(+el.dataset.del,1);save(type,plans);render()}});
}
let loading,who='',book=[],snapshot=null,registryError='',reading=false,repeatRead=false,sourceRecord=null;
const localKey='hostzero.v1.pending';
function chain(){
 if(window.HostChain)return Promise.resolve(window.HostChain);
 if(loading)return loading;
 loading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='chain.js?v=guest1';
  script.onload=()=>window.HostChain?resolve(window.HostChain):reject(Error('Wallet module unavailable.'));
  script.onerror=()=>{loading=null;reject(Error('Unable to load wallet tools. Retry.'))};
  document.head.append(script)
 });
 return loading
}
function session(){
 who=window.HostChain?.address()||'';
 $('#wallet').textContent=who?short(who)+' / disconnect':'connect wallet';
 if(['official','c','rewards'].includes(view))render()
}
window.addEventListener('hzwallet',session);
function popup(){
 const box=document.createElement('dialog');box.className='review';document.body.append(box);
 box.innerHTML='<div class="cap"><b>GUEST / Solana mainnet</b><button class="e">close</button></div><article></article><p role="status"></p>';
 box.querySelector('button').onclick=()=>box.close();box.onclose=()=>box.remove();box.showModal();
 return [box,box.querySelector('article'),box.querySelector('[role=status]')]
}
function failure(e){
 if(/^Preflight rejected/i.test(e?.message||''))return /InvalidAccountForFee|AccountNotFound|InsufficientFundsForFee/.test(e.message)?'Your wallet needs SOL for mainnet fees. No transaction was submitted.':e.message;
 return /reject|cancel|declin|denied/i.test(e?.message)?'Wallet declined the request. Check your wallet history before retrying.':(e?.message||'Request failed. Check your network and try again.').slice(0,250)
}
async function picker(done){
 const [box,body,msg]=popup();msg.textContent='Checking installed wallets…';
 try{
  const sdk=await chain(),ws=sdk.wallets();msg.textContent='';
  body.innerHTML=ws.length?'<p>Choose a wallet. Connecting does not authorize a payment.</p>':'<p>No compatible Solana wallet detected. Open this page in your wallet browser or enable a browser extension, then try again.</p>'+ext('https://phantom.com/','Phantom')+' · '+ext('https://solflare.com/','Solflare');
  for(const w of ws){
   const btn=document.createElement('button');btn.className='hz-wallet';btn.textContent=w.name;body.append(btn);
   btn.onclick=async()=>{
    const buttons=body.querySelectorAll('button');buttons.forEach(x=>x.disabled=true);
    try{msg.textContent='Confirm in your wallet.';await sdk.connect(w);session();box.close();done?.()}
    catch(e){msg.textContent=failure(e);buttons.forEach(x=>x.disabled=false)}
   }
  }
 }catch(e){msg.textContent=failure(e)}
}
$('#wallet').onclick=async()=>{if(!who)return picker();try{await window.HostChain.disconnect()}finally{session()}};
function queued(){try{return JSON.parse(localStorage.getItem(localKey)||'[]').filter(r=>HZ.sig(r.signature))}catch{return []}}
function remember(row,keep){
 const list=queued().filter(r=>r.signature!==row.signature);if(keep)list.push(row);
 try{localStorage.setItem(localKey,JSON.stringify(list))}catch{}
}
async function finalize(proof,body,msg){
 const sdk=await chain();
 body.innerHTML=`<p>Mainnet transaction · ${ext('https://solscan.io/tx/'+proof.signature,'view receipt')}</p><p>${esc(proof.signature)}</p>`;
 remember(proof,true);
 for(let i=0;i<16;i++){
  msg.textContent='Waiting for finality. Do not submit a second transaction.';
  try{
   if(proof.kind==='claim'){
    const slot=await sdk.claimStatus(proof.signature);remember(proof,false);
    msg.textContent='Claim finalized at slot '+num(slot)+'. Inspect the receipt for the exact amount.';
    if(view==='rewards')render();return
   }
   const r=await sdk.api({action:'record',...proof});remember(proof,false);
   msg.textContent='Finalized and recorded.';
   body.innerHTML+=`<p>${link('c/'+r.campaign,'open campaign')} · ${ext('https://solscan.io/token/'+r.mint,'token')}</p>`;
   body.querySelector('a[href^="#"]').onclick=()=>body.closest('dialog').close();
   await loadBook();return
  }catch(e){
   if(e.status===202&&i<15){await new Promise(r=>setTimeout(r,2700));continue}
   msg.textContent=failure(e);const retry=document.createElement('button');retry.textContent='check receipt again';
   retry.onclick=()=>finalize(proof,body,msg);body.append(retry);return
  }
 }
}
function pending(){
 const rows=queued();if(!rows.length)return;
 const slot=document.createElement('div');slot.className='actions';page.prepend(slot);
 for(const proof of rows){
  const btn=document.createElement('button');btn.textContent='check '+proof.kind+' · '+short(proof.signature);
  btn.onclick=()=>{const [,body,msg]=popup();finalize(proof,body,msg)};slot.append(btn)
 }
}
function review(key,row){
 const kind=key==='ads'?'campaign':key;
 const [box,body,msg]=popup();
 const notes={claim:'Collect direct creator fees to your connected wallet. This amount may include other mints. Check network fees and possible account rent before signing.',launch:'The metadata approval publishes your artwork and description. A separate transaction creates the Pump coin and executes the initial buy. The creator keeps fee rights. Network fees and account rent are extra.',campaign:'Your plan becomes public. This signed memo registers the campaign. Your SOL budget remains in your wallet. Approve a single delivery or a batch in your wallet.',join:'Accept this invitation on Solana. Your address and inviter will be public. You pay a network fee. No token approval is requested.',delivery:'Confirm the amount per wallet and each destination. Missing token accounts require additional SOL.'};
 body.innerHTML=`<h2>${kind}</h2>${table([],Object.entries(row).filter(([k])=>k!=='image').map(([k,v])=>[esc(k==='amount'?'per wallet':k),Array.isArray(v)?v.map(esc).join('<br>'):esc(v)||'—']))}
 <p>${notes[kind]}</p><div class="actions"><button data-download>export JSON</button><button class="act" data-send></button></div>`;
 body.querySelector('[data-download]').onclick=()=>download('GUEST-'+kind,row);
 const go=body.querySelector('[data-send]');let prepared=null;
 function label(){go.textContent=!who?'connect wallet':kind==='launch'?'publish metadata & check costs':'check costs'}
 label();
 go.onclick=async()=>{
  if(!who){picker(label);return}
  if(row.official&&(cfg.mint!==row.mint||officialRoot()?.signature!==row.campaign)){msg.textContent='The official mint changed. Close this window and review the new campaign.';return}
  if(kind==='delivery'&&queued().some(p=>p.campaign===row.campaign&&(p.recipients||[p.recipient]).some(w=>(row.recipients||[row.recipient]).includes(w)))){msg.textContent='A delivery is pending. Check its receipt first.';return}
  go.disabled=true;
  try{
   const sdk=await chain();
   if(!box.open)return;
   if(!prepared){
    msg.textContent='Checking mainnet…';
    prepared=await sdk.prepare(kind,row,t=>msg.textContent=t);
    msg.textContent=(kind==='launch'?'New mint '+prepared.proof.mint+' · ':'')+'Wallet '+prepared.wallet+' · network fee '+prepared.fee/1e9+' SOL'+(prepared.debit===null?'':' · estimated total SOL debit '+prepared.debit/1e9+' SOL')+'. Verify amounts in your wallet.';
    go.textContent='sign & send on mainnet';go.disabled=false;return
   }
   msg.textContent='Confirm the transaction in your wallet.';
   const proof=await prepared.send();
   await finalize(proof,body,msg)
  }catch(e){msg.textContent=failure(e);prepared=null;label();go.disabled=false}
 }
}
const observedAt=new Map();
async function observe(){
 if(!cfg.mint||document.hidden)return;
 const rows=all(),batch=[];
 for(const r of book){
  if(r.kind!=='delivery'||r.mint!==cfg.mint)continue;
  const obs=r.hz_followup;
  const buy=!obs?.purchase&&rows.find(t=>t.buy&&t.wallet===r.recipient&&t.time>Date.parse(r.block_time));
  if(!buy&&obs&&Date.now()-Date.parse(obs.observed_at)<180000)continue;
  const key=r.signature+(buy?.signature||'');
  if(Date.now()-(observedAt.get(key)||0)<120000)continue;
  observedAt.set(key,Date.now());
  batch.push({action:'follow',delivery:r.signature,purchase:buy?.signature||undefined});
  if(batch.length>=3)break
 }
 if(batch.length){
  const sdk=await chain().catch(()=>null);if(!sdk)return;
  const done=await Promise.allSettled(batch.map(r=>sdk.api(r)));
  if(done.some(v=>v.status==='fulfilled'))loadBook()
 }
}
const receiptSig=r=>r.metadata?.transaction||r.signature;
// Only relabel internal agent IDs for the UI. Preserve signed records and the v1 API namespace.
const guestAgent = row => /^HZ\.[0-7]$/.test(row.agent) ? {...row,agent:'G.'+row.agent.slice(-1)} : row;
function merged(){
 const official=cfg.mint,base=sourceRecord||{},allEvents=[...(base.events||[])];
 const launches=[...(base.launches||[])],campaigns=[...(base.campaigns||[])],decisions=[...(base.decisions||[])];
 const groups=new Map();
 for(const r of book){
  if(!groups.has(r.campaign))groups.set(r.campaign,[]);
  groups.get(r.campaign).push(r);
  if(r.mint!==official)continue;
  const time=r.block_time,common={project:'HostZero',mint:r.mint,wallet:r.recipient||r.signer,parent:r.parent,generation:r.generation,signature:receiptSig(r),receiptId:r.signature,kind:r.kind,time,finalized:true};
  if(r.kind==='join')decisions.push({...common,agent:'HZ.0',reason:'Joined through a signed invitation.'});
  if(r.kind==='delivery'){
   const observed=r.hz_followup;
   Object.assign(common,{accepted:true,acceptanceSignature:r.metadata.acceptance,agent:'HZ.0',reason:'Recipient accepted a campaign invitation.',purchaseSignature:observed?.purchase,purchaseTime:observed?.bought_at,balance:observed?Number(observed.balance):undefined})
  }
  if(!allEvents.some(e=>e.signature===common.signature&&e.wallet===common.wallet))allEvents.push(common)
 }
 const outcomes=[...(base.outcomes||[])];
 for(const r of book.filter(r=>['launch','campaign'].includes(r.kind))){
  if(r.metadata.external&&r.mint!==official)continue;
  const list=groups.get(r.campaign),members=list.filter(x=>x.kind==='join'),sent=list.filter(x=>x.kind==='delivery');
  const row={...r.metadata,project:'HostZero',signature:r.signature,mint:r.mint,root:r.signer,hosts:members.length,depth:Math.max(0,...members.map(x=>x.generation)),status:r.metadata.external?'official · Pump':'confirmed',local:true};
  if(r.kind==='launch')launches.push(row);
  if(r.metadata.external)campaigns.unshift(row);else campaigns.push(row);
  outcomes.push({name:row.name,delivered:sent.length,repeat:sent.filter(x=>x.hz_followup?.purchase).length})
 }
 const metrics={...base.metrics};
 if(official&&book.some(r=>r.mint===official)){
  const sends=book.filter(r=>r.mint===official&&r.kind==='delivery');
  metrics.hosts??=new Set(book.filter(r=>r.mint===official&&r.kind==='join').map(r=>r.signer)).size;
  if(sends.length)metrics.costSol??=sol(sends.reduce((sum,r)=>sum+Number(r.metadata.fee),0)/1e9/sends.length)
 }
 return {...base,events:allEvents.map(guestAgent),launches,campaigns,decisions:decisions.map(guestAgent),outcomes,metrics}
}
async function loadBook(){
 if(reading){repeatRead=true;return}
 reading=true;
 try{
  const next=[];
  for(let skip=0;;skip+=500){
   const r=await fetch(cfg.endpoint+'/rest/v1/hz_receipts?select=*,hz_followup(*)&order=created_at.desc,signature.desc&limit=500&offset='+skip,{headers:{apikey:cfg.reader},cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(!r.ok)throw Error('Registry unavailable');
   const rows=await r.json();next.push(...rows);if(rows.length<500)break
  }
  if(!registryError&&JSON.stringify(book)===JSON.stringify(next)){observe();if((view==='c'||view==='official')&&!book.length){reading=false;render()}return}
  book=next;readOperator();if(officialRoot())selection.sync();registryError='';state.record=merged();refreshViews();observe()
 }catch{registryError='Receipt service unavailable. Retrying automatically.';if(['official','c','pad','ads'].includes(view)&&!$('#plan'))render()}
 finally{reading=false;if(repeatRead){repeatRead=false;loadBook()}}
}
function refreshViews(){
 if(view==='decisions'){selection.refresh();return}
 if(view==='watch'){watch.refresh();return}
 if(['launch','ads'].includes(view)&&part!=='all'||['docs','how','privacy','terms'].includes(view))return;
 if(view==='infections'||view==='archive'&&part==='infected'){refreshLedger?.();return}
 if(['official','c','holders','archive','pad','ads'].includes(view)){
  if(!page.querySelector('input:focus,select:focus'))render();
 }else update()
}
function decimals(raw,n){
 const str=BigInt(raw).toString().padStart(n+1,'0');
 return n?(str.slice(0,-n)+'.'+str.slice(-n)).replace(/\.?0+$/,''):str
}
function rewards(){
 const wallet=who;
 page.innerHTML=`<div class="arch"><div class="big">Creator <em>rewards</em></div>
 ${cfg.mint?`<section id="operator-status">${operatorPanel()}</section>`:''}
 <p>${link('official','official campaign')} · ${link('infections','confirmed deliveries')}</p>
 <p>Check the direct Pump and PumpSwap vaults for your connected wallet. Fees from several mints can share a vault.</p>
 <div class="actions">${wallet?addr(wallet)+' <button id="check-vaults">refresh balances</button>':'<button class="act" id="reward-connect">connect wallet</button>'} ${link('ads/all','campaigns')} · ${link('docs/money','accounting')}</div>
 <div id="vault-state" role="status"></div><div id="vault-table"></div>
 <div class="research"><section><h2>01 / Check</h2>Balances are in SOL and USDC. Rent is excluded from the SOL vault. Shared fee configurations and unswept curve amounts are outside these totals.</section>
 <section><h2>02 / Collect</h2>Check costs and confirm in your wallet. The destination is your own account. Existing wrapped SOL accounts stay open. You may receive wrapped SOL for the PumpSwap portion.</section>
 <section><h2>03 / Distribute</h2>Open a campaign you started, review the suggested recipients and send tokens from your own balance. Collecting does not authorize spending.</section></div></div>`;
 if(!wallet){$('#reward-connect').onclick=()=>picker();return}
 const msg=$('#vault-state'),grid=$('#vault-table'),btn=$('#check-vaults');
 async function check(){
  if(document.hidden||!msg.isConnected||wallet!==who||btn.disabled)return;
  btn.disabled=true;msg.textContent='Reading mainnet vaults…';
  try{
   const sdk=await chain(),b=await sdk.vaults(wallet);
   if(!msg.isConnected||who!==wallet)return;
   const labels=['SOL','USDC'];
   msg.textContent='Finalized slot '+num(b.slot)+' · '+stamp(Date.now())+' UTC';
   grid.innerHTML=table(['asset','Pump','PumpSwap','available','action'],labels.map((k,i)=>{
    const [p,a]=b[k],unit=i?6:9;
    return [k,ext('https://solscan.io/account/'+b.addresses[2*i],decimals(p,unit)),ext('https://solscan.io/account/'+b.addresses[2*i+1],decimals(a,unit)),decimals(p+a,unit),p+a>0n?`<button data-claim="${k}">review claim</button>`:'no balance']
   }));
   $$('[data-claim]').forEach(button=>button.onclick=()=>{
    const currency=button.dataset.claim,total=b[currency][0]+b[currency][1];
    review('claim',{currency,amount:decimals(total,currency==='SOL'?9:6),baseUnits:String(total),destination:wallet})
   })
  }catch(e){grid.replaceChildren();msg.textContent=failure(e)}
  finally{btn.disabled=false}
 }
 btn.onclick=check;check();
 const timer=setInterval(check,60000);stop.push(()=>clearInterval(timer))
}
async function rankCampaign(root,members,delivered,ranked){
 const area=$('#ranking'),wallet=who;
 if(area&&root.metadata.external===true){
  area.innerHTML=`<h2>Official delivery queue</h2>${selection.block('queue')}<p>${link('decisions','selection log')} · ${link('training','seven-day results')}</p>`;
  selection.sync();return
 }
 if(!area||!members.length)return;
 const waiting=members.filter(m=>!delivered.has(m.signer));
 if(!waiting.length){area.textContent='All enrolled wallets have received a delivery.';return}

 try{
  const signal=root.metadata.attribution==='activity signals'||root.metadata.priority==='returning buyers';
  const q=cfg.endpoint+'/rest/v1/hz_rank?campaign=eq.'+root.signature+'&order=signature.asc';
  const samples=[];
  for(let n=0;;n+=500){
   const res=await fetch(q+'&limit=500&offset='+n,{headers:{apikey:cfg.reader},cache:'no-store',signal:AbortSignal.timeout(9000)});
   if(!res.ok)throw Error('Screening service unavailable.');
   const chunk=await res.json();samples.push(...chunk);if(chunk.length<500)break
  }
  if(!area.isConnected||who!==wallet)return;
  const byWallet=new Map(samples.map(x=>[x.signer,x]));
  const sorted=waiting.filter(x=>byWallet.has(x.signer));
  const priority=root.metadata.priority;
  if(signal||priority==='new buyers')sorted.sort((a,b)=>{
   const x=byWallet.get(a.signer),y=byWallet.get(b.signer);
   if(priority==='new buyers')return Number(x.has_history)-Number(y.has_history);
   return (y.score??-1)-(x.score??-1)||Number(y.has_history)-Number(x.has_history)
  });
  const trained=samples.some(r=>r.score!=null);
  const why=signal?'historical purchases and referrals':priority==='new buyers'?'no earlier observed purchase first':ranked?'accepted invitations':'enrollment time';
  const items=sorted.slice(0,12);
  area.innerHTML=`<h2>Delivery queue · ${sorted.length} eligible</h2>
  <p>Ordered by ${why}. ${trained?'Rates use prior 7-day outcomes.':'No reliable rate yet. Ranking uses observed actions only.'} ${link('docs/screening','how scoring works')}</p>
  ${table(['rank','wallet','evidence','7d sample','estimated buy rate'],items.map((m,i)=>{
   const x=byWallet.get(m.signer);
   return [i+1,addr(m.signer),x.has_history?'earlier verified buy':'signed opt-in',num(x.observations),x.score==null?'—':num(x.score*100)+'%']
  }))}
  ${!root.metadata.external&&wallet===root.signer&&items.length?'<div class="actions"><button id="next-gift" class="act">review next delivery</button></div>':''}`;
  if(!root.metadata.external&&wallet===root.signer&&items.length>1){
   const recipients=items.slice(0,4).map(m=>m.signer);
   const btn=document.createElement('button');btn.textContent='review next '+recipients.length+' together';btn.id='batch-gift';
   $('#next-gift').after(btn);
   btn.onclick=()=>{
    const [box,body]=popup();
    const pref='hz.amount.'+root.signature+'.'+wallet;
    body.innerHTML=`<h2>One transaction · ${recipients.length} wallets</h2><p>First eligible recipients in queue order. The same amount goes to each wallet. This browser remembers the amount for this campaign.</p><form><label>Tokens per wallet<input required name="amount" inputmode="decimal" pattern="[0-9]+([.][0-9]+)?" maxlength="32"></label><p><button>review recipients & total</button></p></form>`;
    try{body.querySelector('input').value=localStorage.getItem(pref)||''}catch{}
    body.querySelector('form').onsubmit=e=>{
     e.preventDefault();const amount=e.target.elements.amount.value.trim(),places=(amount.split('.')[1]||'').length;
     const total=decimals(BigInt(amount.replace('.',''))*BigInt(recipients.length),places);
     try{localStorage.setItem(pref,amount)}catch{}
     box.close();review('delivery',{mint:root.mint,campaign:root.signature,root:root.signer,recipients,amount,total,...(root.metadata.external?{official:true}:{})})
    }
   }
  }
  if($('#next-gift'))$('#next-gift').onclick=()=>page.querySelector('[data-give="'+members.indexOf(items[0])+'"]')?.click()
 }catch(e){area.textContent=failure(e)}
}
function detail(id=part){
 const part=id;
 const r=book.find(r=>r.signature===part&&['launch','campaign'].includes(r.kind));
 if(!r||r.metadata.external&&r.mint!==cfg.mint){page.innerHTML='<p>'+esc(registryError||(reading?'Loading campaign…':'No campaign loaded for this receipt.'))+' '+link('ads/all','all campaigns')+'</p>';return}
 const members=book.filter(x=>x.campaign===part&&x.kind==='join');
 const delivered=book.filter(x=>x.campaign===part&&x.kind==='delivery');
 const member=members.find(m=>m.signer===who);
 const inviter=HZ.mint(sub)?sub:r.signer,root=r.signer;
 if(sub&&(!HZ.mint(sub)||inviter!==root&&!members.some(m=>m.signer===inviter))){page.innerHTML='<p>Invalid inviter. '+link('c/'+part,'open root campaign')+'</p>';return}
 const plan={mint:r.mint,campaign:r.signature,root,...(r.metadata.external?{official:true}:{})};
 const share=location.href.split('#')[0]+'#/c/'+part+'/'+(member?who:root);
 const able=who===root;
 const connections=new Map(),queued=new Map(delivered.map(d=>[d.recipient,d]));
 for(const m of members)connections.set(m.parent,1+(connections.get(m.parent)||0));
 const ranked=!r.metadata.external&&(r.metadata.attribution==='activity signals'||r.metadata.priority==='accepted invitations');
 members.sort((a,b)=>Number(queued.has(a.signer))-Number(queued.has(b.signer))||(ranked?(connections.get(b.signer)||0)-(connections.get(a.signer)||0):0)||a.slot-b.slot||(a.signature<b.signature?-1:1));
 
 page.innerHTML=`<div class="arch"><div class="big">${artwork(r)}${esc(r.metadata.name)} · <em>${members.length} joined</em></div>
 <div class="hz-split"><div class="detail">
 <h2>${r.metadata.external?'Official GUEST · Pump launch':r.kind==='launch'?'Pump launch':'Distribution campaign'}</h2>
 ${r.kind==='launch'||r.metadata.external?ext('https://pump.fun/coin/'+r.mint,'open on pump.fun')+' · ':''}${ext('https://solscan.io/tx/'+part,'root receipt')}
 <p>mint · ${addr(r.mint)}　root · ${addr(root)}</p>
 <p>${esc(r.metadata.audience||'Open by invitation.')}</p>
 ${r.kind==='campaign'&&!r.metadata.external?`<p>Planned budget · ${esc(r.metadata.budget)} SOL　distribution · ${esc(r.metadata.share)}%</p>`:''}
 <p>Each person accepts a public invitation. ${r.metadata.external?'One token per eligible wallet as rewards allow. Joining links your public address to a recent market signal, if available. The match and transaction reference are public. No match is required.':'The root wallet approves deliveries.'} Accepting an invitation does not guarantee delivery. ${r.metadata.external?link('infections','track infections'):''}</p></div>
 <div class="detail"><h2>${able?'Root wallet':member?'Joined · generation '+member.generation:'Invited by '+short(inviter)}</h2>
 ${able||member?'':`<button id="join" class="act">accept invitation</button>`}
 <p>Invitation link · ${member?'your branch':'root'}</p><input readonly id="invite" aria-label="Invitation link" value="${esc(share)}"><button id="copyLink">copy link</button>
 <p>${delivered.length} confirmed deliveries · ${members.length-delivered.length} waiting</p></div></div>
 ${r.metadata.external?'<section id="operator-status">'+operatorPanel()+'</section>':''}<section id="ranking" aria-live="polite"></section><h2>Invitation tree</h2><p class="d">Invitation history · pending recipients first · ${ranked?'most accepted invitations first':'oldest acceptance first'}. Children count signed invitations only.</p>
 ${table(['wallet','parent','generation','children','joined UTC','delivery'],members.map((x,i)=>{
 const sent=queued.get(x.signer);
 return [addr(x.signer),addr(x.parent),x.generation,connections.get(x.signer)||0,ext('https://solscan.io/tx/'+x.signature,stamp(Date.parse(x.block_time))),sent?ext('https://solscan.io/tx/'+receiptSig(sent),decimals(sent.metadata.raw,sent.metadata.decimals)+' tokens'):able&&!r.metadata.external?`<button data-give="${i}">deliver</button>`:'pending']
 }))}${members.length?'':'<p>Share an invitation to start a branch.</p>'}</div>`;
 rankCampaign(r,members,queued,ranked);
 $('#copyLink').onclick=async()=>{try{await navigator.clipboard.writeText(share);$('#copyLink').textContent='copied'}catch{$('#invite').select()}};
 if($('#join'))$('#join').onclick=()=>review('join',{...plan,parent:inviter});
 $$('[data-give]').forEach(b=>b.onclick=()=>{
  const recipient=members[+b.dataset.give].signer;
  const [box,body]=popup();
  body.innerHTML=`<p>Send tokens to ${recipient}</p><form><label>Token amount<input required name="amount" inputmode="decimal"></label><p><button>review delivery</button></p></form>`;
  body.querySelector('form').onsubmit=e=>{e.preventDefault();const amount=e.target.elements.amount.value.trim();box.close();review('delivery',{...plan,recipient,amount})}
 })
}
async function lookupHolders(wallet){
 const mint=cfg.mint;if(!mint)return;
 const report=$('#owner-result');if(!report)return;
 report.textContent='Reading finalized accounts…';
 try{
  const d=await (await chain()).api({action:'holders',wallet});
  if(d.mint!==cfg.mint||!report.isConnected)return;
  if(wallet){
   report.innerHTML='Slot '+num(d.slot)+(d.accounts.length?table(['token account','balance'],d.accounts.map(a=>[addr(a.address),esc(a.amount)])):' · no token accounts for this mint.');return
  }
  snapshot=d.history;const latest=snapshot[0];
  if(!latest){report.textContent='No token accounts found.';return}
  report.innerHTML=`<p>Largest token accounts · finalized slot ${num(latest.slot)} · ${stamp(Date.parse(latest.created_at))} UTC</p>`+table(['owner','account','balance','share of supply'],latest.rows.map(x=>[addr(x.wallet),addr(x.account),esc(x.balance),x.share==null?'—':num(x.share)+'%']));
  if(part==='chart')report.innerHTML+=table(['sample UTC','accounts','combined supply share'],snapshot.map(s=>[stamp(Date.parse(s.created_at)),s.rows.length,num(s.rows.reduce((n,a)=>n+(a.share||0),0))+'%']))
 }catch(e){report.textContent=failure(e)}
}
function holderTools(){
 const section=document.createElement('section');section.className='holder-read';
 section.innerHTML=`<h2>Mainnet balances</h2><p>Inspect a wallet or the 20 largest token accounts. An owner may have several accounts. Pools can also hold tokens.</p>
 <div class="actions"><input id="owner-address" placeholder="Solana wallet" aria-label="Solana wallet"><button id="owner-go">check wallet</button><button id="top-go">largest accounts</button></div>
 <div id="owner-result" role="status"></div>`;
 page.prepend(section);
 if(!cfg.mint){$('#owner-result').textContent='Official mint required for account lookup.';$('#top-go').disabled=$('#owner-go').disabled=true;return}
 $('#owner-go').onclick=()=>{const w=$('#owner-address').value.trim();if(HZ.mint(w))lookupHolders(w);else $('#owner-result').textContent='Enter a Solana address.'};
 $('#top-go').onclick=()=>lookupHolders();
 if(part!=='lookup')lookupHolders()
}
function wireForm(key,update){
 const form=$('#plan'),plans=read(key),i=part==='edit'?Number(sub):-1,existing=plans[i];
 if(existing)for(const [k,v] of Object.entries(existing)){const el=form.elements.namedItem(k);if(el&&el.type!=='file')el.value=v}
 const values=()=>Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string'));
 const sync=()=>update(values());
 form.oninput=sync;sync();
 const readFile=()=>new Promise((resolve,reject)=>{
  const file=form.elements.namedItem('art')?.files[0];if(!file)return resolve(existing?.image||'');
  const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)
 });
 form.onsubmit=async ev=>{
  ev.preventDefault();const msg=$('#status');
  try{
   const row={...values(),date:new Date().toISOString(),image:await readFile()};
   if(key==='ads'&&!HZ.mint(row.name)){msg.textContent='Check the mint address.';return}
   if(ev.submitter?.value==='review'&&key==='launch'&&!row.image){msg.textContent='Select artwork before publishing.';return}
   if(!row.name.trim()){msg.textContent='Enter a name or address.';return}
   if(ev.submitter?.value==='review'){review(key,row);return}
   if(ev.submitter?.value==='export'){download('GUEST-'+key,row);msg.textContent='Draft exported.';return}
   if(existing)plans[i]=row;else plans.unshift(row);
   if(!save(key,plans))throw Error();
   location.hash='/'+key+'/drafts'
  }catch{msg.textContent='Cannot save here. Try exporting the draft instead.'}
 }
}
const actions=`<div class="actions"><button class="act" type="submit" value="review">review on mainnet</button><button type="submit" value="save">save draft</button><button type="submit" value="export">export JSON</button></div><span id="status" role="status"></span>`;
const target=`<label>who should join this campaign?<textarea name="audience" maxlength="480" rows="3" placeholder="people who return to a token on different days"></textarea></label>`;
function launch(){
 page.innerHTML=`<div><div class="big">Launch a coin with its own <em>infection tree</em></div>
 <div class="launch">
 <section class="lbox"><div class="lh2"><b>1</b><span>prepare your coin here</span></div>
 <form id="plan" autocomplete="off"><div class="lf">${target}
 <div class="fields"><label>name<input name="name" maxlength="32" required placeholder="coin name"></label><label>ticker<input name="symbol" required maxlength="10" pattern="[A-Za-z0-9]{1,10}" placeholder="TICKER"></label></div>
 <label class="hz-file">artwork · up to 1 MB<input name="art" type="file" accept="image/png,image/webp,image/jpeg"><span id="art-label">choose artwork</span></label>
 <label>description<textarea name="description" rows="2" maxlength="500" placeholder="what brings this community together?"></textarea></label>
 <div class="fields">${['website','X','Telegram'].map(k=>`<label>${k}<input type="url" pattern="https://.+" name="${k}" placeholder="https://"></label>`).join('')}</div>
 <div class="fields"><label>pair<select name="pair"><option>SOL</option><option>USDC</option></select></label><label>first buy · <span id="quote">SOL</span><input type="number" name="buy" value="0" min="0" max="100000" step="0.001"></label></div></div>
 <div class="lp"><div class="token-view"><img hidden id="image" alt="Selected artwork"><b id="ticker"></b></div>
 <div id="descr"></div><p class="d">target audience</p><b id="aud"></b><p class="d">planned pair / initial purchase</p><span id="size"></span>
 <p class="d">distribution priority</p><select name="priority"><option>shared interests</option><option>returning buyers</option><option>new buyers</option><option>accepted invitations</option></select>
 <p class="d">contact budget · <output id="prop">80%</output></p><input type="range" min="0" max="100" value="80" name="distribution" aria-label="distribution share"><div class="allocation"><i></i></div><p class="d">red · distribution　white · operating reserve</p><p>The percentage is a budget target. No fee rights are reassigned. You approve deliveries individually or in batches.</p>${actions}
 <p class="d agree">Read the ${link('terms/launch','launch terms')} and ${link('privacy/browser','storage policy')}.</p></div></form></section>
 <section class="lbox"><div class="lh2"><b>2</b><span>already have a token?</span></div><div class="way2"><p>Start with an existing Solana mint and a description of the people you want to reach.</p>
 <ol><li>Set a budget and estimate the cost per contact.</li><li>Choose how to track participation across generations.</li><li>Review the distribution plan and its operating budget.</li></ol>
 <p>${link('ads','create a campaign plan')}</p><hr><p class="d">After registration</p>
 <p>Share the invitation link. Wallets opt in on Solana. The root reviews each token transfer and pays its network fees. No automatic spending permission is granted.</p>
 <p>${link('docs/money','funding rules')} · ${link('pad','all coins')}</p></div></section></div></div>`;
 let url;stop.push(()=>{if(url)URL.revokeObjectURL(url)});
 wireForm('launch',v=>{
  $('#quote').textContent=v.pair;
  $('#prop').value=v.distribution+'%';$('.allocation i').style.width=v.distribution+'%';
  $('#ticker').textContent='$'+(v.symbol||'TICKER').toUpperCase()+' · '+(v.name||'coin name');
  $('#descr').textContent=v.description;$('#aud').textContent=v.audience||'No preference';$('#size').textContent=v.pair+' / '+v.buy+' '+v.pair;
  const input=$('[name=art]'),f=input.files[0],img=$('#image');
  const valid=!f||(f.size<=1048576&&['image/png','image/webp','image/jpeg'].includes(f.type));
  $('#art-label').textContent=f?.name||(part==='edit'&&read('launch')[+sub]?.image?'replace artwork':'choose artwork');
  input.setCustomValidity(valid?'':'Choose a PNG, JPEG or WebP under 1 MB.');
  if(url)URL.revokeObjectURL(url);
  const data=f&&valid?(url=URL.createObjectURL(f)):part==='edit'?read('launch')[+sub]?.image:'';
  img.hidden=!data;if(data)img.src=data;
 })
}
function campaign(){
 page.innerHTML=`<div class="ads1"><div class="big">Start a campaign for an existing <em>Solana token</em></div>
 <form class="budget" id="plan">
 <section><h3><u>1</u> campaign budget</h3><div class="big" id="total"></div>
 <label>token mint<input name="name" maxlength="44" pattern="[1-9A-HJ-NP-Za-km-z]{32,44}" required placeholder="Solana mint address"></label>
 <label>budget · SOL<input type="number" min="0" max="100000" name="sol" step="0.000001" value="1" required></label>
 ${target}</section>
 <section><h3><u>2</u> direct distribution</h3><div class="big" id="direct"></div>
 <label>distribution share · %<input type="number" min="0" max="100" name="share" value="80" required></label>
 <label>estimated cost per contact · SOL<input type="number" min="0.000000001" max="100000" name="unit" step="0.000000001" value="0.001" required></label>
 <p class="d">Editable assumptions. Include token value, account creation and network costs.</p></section>
 <section><h3><u>3</u> expected participation</h3><div class="big" id="reach"></div>
 <label>activation rate · %<input type="number" min="0" max="100" value="10" name="rate" required></label>
 <label>attribution<select name="attribution"><option>accepted invitations</option><option>activity signals</option></select></label>
 <p>Track voluntary actions separately from deliveries. An estimate cannot tell you who will take part.</p></section>
 <section><h3><u>4</u> remaining budget</h3><div class="big" id="other"></div>
 <p>Reserve for operating costs and future rounds. Actual costs depend on network fees.</p>
 <p class="d">Review does not move funds.</p>${actions}<p>${link('terms/campaigns','campaign terms')}</p></section>
 </form></div>`;
 wireForm('ads',v=>{
 const r=[v.sol,v.unit,v.share].includes('')?null:HZ.budget(+v.sol,+v.unit,+v.share);
 $('#total').textContent=Number(v.sol).toLocaleString('en-US',{maximumFractionDigits:9})+' SOL';$('#direct').textContent=r?num(r.count)+' contacts':'—';
 $('#reach').textContent=r&&+v.rate<=100&&+v.rate>=0?num(Math.floor(r.count*v.rate/100))+' hosts':'—';
 $('#other').textContent=r?r.other.toLocaleString('en-US',{maximumFractionDigits:9})+' SOL':'—'
 })
}
function docs(){
 const entries=guide[view];page.innerHTML=`<div class="docs"><nav>${entries.map(([k,t])=>link(view+'/'+k,t,k===part?'r':'')).join('')}</nav><div>${entries.map(([k,t,...body])=>`<section id="entry-${k}"><h2>${t}</h2>${body.map(p=>`<p>${p}</p>`).join('')}</section>`).join('')}</div></div>`;
 const focus=entries.find(x=>x[0]===part);if(focus)requestAnimationFrame(()=>document.getElementById('entry-'+focus[0])?.scrollIntoView());
}
function artwork(r){
 if(cfg.mint&&r?.mint===cfg.mint)return '<img class="token-mark" src="guest.png" alt="GUEST">';
 const url=r?.metadata?.image||r?.image;
 return typeof url==='string'&&url.startsWith(cfg.endpoint+'/storage/v1/object/public/hostzero-art/')?`<img class="token-mark" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''
}
function listings(coin){
 const key=coin?'launch':'ads',list=(state.record?.[coin?'launches':'campaigns']||[]).filter(r=>HZ.mint(r.mint)&&HZ.sig(r.signature));
 const draw=()=>{
 const match=$('#query').value.toLowerCase(),rs=list.filter(x=>[x.name,x.mint,x.symbol].join(' ').toLowerCase().includes(match));
 $('#ledger').innerHTML=table(['token','mint','first host','hosts','depth','status','proof'],rs.map(r=>[r.local?link('c/'+r.signature,artwork(r)+esc(r.name)+' · '+esc(r.symbol)):esc(r.name)+' · '+esc(r.symbol),addr(r.mint),HZ.mint(r.root)?addr(r.root):'—',esc(r.hosts),esc(r.depth),esc(r.status),ext('https://solscan.io/tx/'+r.signature,'transaction')]))+(rs.length?'':`<p>No matching GUEST records. ${link(key,coin?'launch a coin':'start a campaign')}</p>`)
 };
 page.innerHTML=`<div class="arch"><div class="big">All ${coin?'coins':'campaigns'} · <em>${list.length} published</em></div><p>Only finalized records appear here. ${esc(registryError)}</p>
 <div class="actions"><input id="query" type="search" aria-label="search" placeholder="name, ticker or mint">${link(key,coin?'+ launch a coin':'+ new campaign')}${link(key+'/drafts',read(key).length+' drafts')}</div><div id="ledger"></div></div>`;
 $('#query').oninput=draw;draw()
}
function records(){
 const holders=view==='holders',d=state.record||{},list=(holders?d.holders||[]:d.events||[]).filter(r=>(holders||r.finalized===true)&&HZ.mint(r.wallet)&&HZ.sig(r.signature));
 const title=holders?'indexed wallet records':'confirmed events',snap=(d.history||[]).filter(x=>Number.isFinite(x.count)&&Number.isFinite(Date.parse(x.time)));
 page.innerHTML=`<div class="arch"><div class="hz-split"><div><div class="big"><em>${num(list.length)}</em> ${title}</div><p>${holders?'Balances and rewards · '+link('docs/holders','counting rules'):'Follow each distribution from its first transaction. <a href="#/infections">See infected wallets</a>'}</p></div>
 <div>${holders?`<div class="graph trend ${part==='chart'?'wide':''}"><canvas aria-label="Holder history"></canvas></div>${link(part==='chart'?'holders':'holders/chart',part==='chart'?'close chart':'expand chart')}`:link('web','open wallet map')}</div></div>
 <div class="actions"><input id="lookup" placeholder="find a wallet or transaction" type="search" aria-label="find a wallet"><select id="kind" aria-label="filter records"><option>all</option>${[...new Set(list.map(x=>x.kind))].map(x=>'<option>'+esc(x)+'</option>').join('')}</select><button id="export">export CSV</button></div>
 <div class="hz-split"><div id="ledger"></div><div class="detail"><h2>${holders?'Rewards for holders':'Host paths'}</h2>
 ${holders?table(['source','distributed','proof'],(d.rewards||[]).filter(r=>HZ.sig(r.signature)).map(r=>[esc(r.symbol),esc(r.amount),ext('https://solscan.io/tx/'+r.signature,'verify')])):table(['generation','confirmed'],[...new Set(list.map(r=>r.generation))].map(g=>[esc(g),list.filter(r=>r.generation===g).length]))}
 <p class="d">${holders?'A positive balance is a holding. <a href="#/infections">Inspect infected wallets</a> to check later activity.':'A delivery records a transfer. An accepted referral links a host to a parent.'}</p>${link('docs/check','verification guide')}</div></div></div>`;
 if(holders)canvas($('canvas'),(c,w,h)=>{
 if(!snap.length){text(c,'No confirmed indexed holder snapshots',8,h/2);return}
 const max=Math.max(1,...snap.map(x=>x.count));c.fillStyle=red;
 snap.forEach((x,i)=>c.fillRect(i*w/snap.length,h-20,w/snap.length,-x.count/max*(h-30)));text(c,stamp(Date.parse(snap.at(-1).time)),5,h-10)
 });
 const run=()=>{
 const v=$('#lookup').value.toLowerCase(),k=$('#kind').value,rs=list.filter(r=>(k==='all'||r.kind===k)&&[r.wallet,r.signature,r.parent].join(' ').toLowerCase().includes(v));
 $('#ledger').innerHTML=table(holders?['wallet','balance','share','source','rewards','proof']:['wallet','parent','generation','event','proof'],rs.map(r=>[addr(r.wallet),...(holders?[esc(r.balance),esc(r.share),esc(r.kind),esc(r.rewards)]:[HZ.mint(r.parent)?addr(r.parent):'root',esc(r.generation),esc(r.kind)]),ext('https://solscan.io/tx/'+r.signature,'verify')]))+(rs.length?'':'<p>No indexed records for this selection.</p>');
 $('#export').disabled=!rs.length;$('#export').onclick=()=>download('GUEST-'+view,rs)
 };
 $('#export').textContent='export JSON';$('#kind').onchange=$('#lookup').oninput=run;run();if(part==='lookup')$('#lookup').focus()
}
function portrait(){
 page.innerHTML=`<div class="self"><div class="ptop"><div class="hzportrait"><img src="guest.png" alt="GUEST"></div><div><div class="big">GUEST · self-portrait</div><p>Two faces, one host. The white face stays perfectly still. The little red one in its eye is already smiling.</p><a href="guest.png" download="GUEST.png">download the logo</a></div></div>
 <section><h2>GUEST in plain text</h2><p>Official GUEST swaps only. Each block represents the SOL volume in a five-second interval, scaled to that pool’s peak.</p><pre id="ascii"></pre><button id="txt">download ASCII</button> · ${link('web','wallet map')}</section></div>`;
 const lines=state.list.map(m=>{const b=HZ.candles(m.rows,5).slice(-70),max=Math.max(...b.map(x=>x.b+x.s));return m.symbol.padEnd(16)+b.map(x=>'▁▂▃▄▅▆▇█'[Math.floor((x.b+x.s)/max*7)]).join('')});
 $('#ascii').textContent=lines.join('\n')||'No swaps recorded.';$('#txt').disabled=!all().length;
 $('#txt').onclick=()=>{const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='GUEST.txt';a.click()}
}
function how(){
 page.innerHTML=`<div class="how"><div class="hero"><div><div class="big">What happens <em>after the airdrop?</em></div>
 <p class="lead">A token can reach thousands of addresses and stop there. GUEST follows the next move. Does the recipient buy more? Does another wallet join?</p>
 <p class="lead">Start with one wallet. Count each verified transfer, then follow the branches that keep growing.</p>
 <p>${link('web','explore GUEST wallets')} · ${link('docs','read the methodology')}</p></div>
 <div class="hzportrait"><img src="guest.png" alt="GUEST"></div></div>
 ${steps.map(([title,body,k,t,fields],i)=>`<section><div><h2><u>${i+1}</u><span>${title}</span></h2><p>${body}</p>${link(k,t)}</div><div class="hp"><p class="d">record / ${String(i+1).padStart(2,'0')}</p>${table([],fields.map(x=>x.split('|')))}</div></section>`).join('')}</div>`
}
function render(){
 reset();watch.reset();page.replaceChildren();[view='',part='',sub='']=location.hash.replace(/^#\/?/,'').split('/');
 if(/^HZ\.[0-7]$/.test(view))view='G.'+view.slice(-1);
 header();
 const routes={'':home,infections,w:wallet,holders:records,archive:records,trades,web,training,pad:()=>listings(true),self:portrait};
 if(view==='archive'&&part==='infected')infections();
 else if((view==='launch'||view==='ads')&&part==='drafts')drafts(view);
 else if(view==='ads'&&part==='all')listings(false);
 else if(view==='watch')watch.route(page,Number(part));
 else if(view==='decisions')selection.route(page,part);
 else if(view==='official')official();
 else if(view==='c')detail();
 else if(view==='rewards')rewards();
 else if(view==='launch')launch();
 else if(view==='ads')campaign();
 else if(['docs','terms','privacy'].includes(view))docs();
 else if(view==='how')how();
 else if(/^G\.[0-7]$/.test(view))live(()=>agent(+view.slice(-1)));
 else if(['archive','holders','pad'].includes(view)){routes[view]();if(view==='holders')holderTools()}
 else if(Object.hasOwn(routes,view))live(routes[view]);
 else page.innerHTML=`<p class="big">No GUEST record at this address.</p><p>${link('','return home')}</p>`;
 if(['launch','ads','pad','official','c','rewards'].includes(view))pending()
 if(!view||view==='training'||view==='G.0')watch.read();
 if(view==='training'||view==='G.0')selection.sync()
}
applyConfig({mint:cfg.mint,handle:cfg.x});
window.addEventListener('hashchange',()=>{scrollTo(0,0);filters.web=null;filters.multi=false;render()});
session();render();followHostZero(cfg,applyConfig,receive,'official',loadBook);
loadBook();setInterval(()=>{if(!document.hidden)loadBook()},45000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadBook()});
function poll(){if(cfg.api||HZ.mint(cfg.market))pull()}
setInterval(readOperator,15000);poll();setInterval(poll,6500);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTrades();else poll()})
})();

