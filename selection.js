'use strict';
// Public receipts only. No authority to sign, enroll or send.
function makeSelection({cfg,link,ext,esc,short,addr,stamp,table,root,watch}){
 const tag=i=>i?'OBS.'+String(i).padStart(2,'0'):'open queue';
 const channel=i=>i?link('watch/'+i,tag(i)):tag(i);
 const tx=(s,t)=>HZ.sig(s?.split(':')[0])?ext('https://solscan.io/tx/'+s.split(':')[0],t):'—';
 const pool=r=>HZ.mint(r.source_mint)?ext('https://solscan.io/token/'+r.source_mint,short(r.source_mint)):'—';
 const reason=r=>r.aged?'15 min · oldest first':r.estimate!=null?'7d score '+rate(r.estimate):r.channel?'rule match':'signed join';
 const rate=n=>n==null?'—':(100*n).toFixed(1)+'%';
 const label=r=>r.channel?tag(r.channel)+' · '+watchRules[r.channel-1][0]:'signed join';
 let stats=[],rank=[],campaign='',requestId=0,last=0,failed=false;
 const active=()=>root()?.signature||'';
 const current=()=>campaign&&campaign===active();
 async function read(view,id,extra){
  const url=cfg.endpoint+'/rest/v1/'+view+'?campaign=eq.'+encodeURIComponent(id)+'&'+extra;
  const response=await fetch(url,{headers:{apikey:cfg.reader},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw Error('Read failed');
  const data=await response.json();
  if(!Array.isArray(data)||data.some(r=>r.campaign!==id))throw Error('Unexpected scope');
  return data
 }
 function queue(){
  if(!active())return `<p>${link('official','Official campaign')} · Waiting for a verified launch. Market observers are running independently.</p>`;
  if(!current())return failed?'Queue unavailable. Retrying…':'Reading signed invitations…';
  return `<p>${failed?'<em>Delayed</em> · ':''}${stamp(last)} UTC · First 12 eligible wallets · ${link('docs/screening','ordering rules')}</p>`+
   (rank.length?table(['rank','wallet','enrollment','signal','basis','prior swap'],rank.map(r=>[r.position,addr(r.signer),tx(r.signature,'signed'),channel(r.channel),reason(r),tx(r.source_tx,'verify')])):'<p>No pending signed invitations.</p>')
 }
 function scores(){
  const rows=current()?stats:[];
  const cohort=rows.map(r=>[channel(r.channel),r.channel?esc(watchRules[r.channel-1][0]):'no rule match',r.enrolled,r.sent,r.later_buys,r.wins+' / '+r.completed,rate(r.estimate)]);
  return `<h2>Official deliveries by rule</h2><p>${link('docs/screening','How weights change')} · Each join belongs to one group. Only completed seven-day windows inform future scores.</p>`+
   (cohort.length?table(['observer','signal','joined','delivered','later buyers','7d buys / closed','estimate'],cohort):
      `<p class="d">${!active()?'Awaiting the official mint and verified invitations.':failed?'Results delayed. Retrying…':current()?'No confirmed joins yet.':'Reading outcomes…'}</p>`)
 }
 function block(kind){
  return `<div data-selection="${kind}">${kind==='queue'?queue():scores()}</div>`
 }
 function paint(){
  for(const el of document.querySelectorAll('[data-selection]')){
   const html=el.dataset.selection==='queue'?queue():scores();
   if(el.innerHTML!==html){
    const scroll=el.querySelector('.scroll')?.scrollLeft;
    el.innerHTML=html;
    if(scroll&&el.querySelector('.scroll'))el.querySelector('.scroll').scrollLeft=scroll
   }
  }
 }
 async function sync(){
  const id=active(),token=++requestId;
  if(!id){campaign='';stats=[];rank=[];paint();return}
  try{
   const [s,q]=await Promise.all([read('hz_effectiveness',id,'order=channel.asc'),read('hz_priority',id,'order=position.asc&limit=12')]);
   if(token!==requestId||id!==active())return;
   campaign=id;stats=s;rank=q;last=Date.now();failed=false;
  }catch{if(token===requestId)failed=true}
  paint()
 }
 function route(page,focus){
  const sel=Number(focus);
  page.innerHTML=`<div class="arch observatory selections">
  <p>${link('','terminal')} · ${link('watch','market observers')} · ${link('official','official campaign')} · ${link('training','outcomes')}</p>
  <div class="big">From signal to <em>delivery</em></div>
  <p>Only wallets that sign an invitation can enter. We freeze the most recent matching rule when the join is recorded. A wallet without a match can still receive tokens.</p>
  <h2>Dispatch order</h2>${block('queue')}
  <h2>Selection log</h2>
  <div class="actions"><select id="sel-channel" aria-label="Observer"><option value="">all groups</option>${Array.from({length:13},(_,i)=>`<option value="${i}" ${focus!==''&&i===sel?'selected':''}>${esc(label({channel:i}))}</option>`).join('')}</select>
  <input type="search" id="sel-wallet" placeholder="Full Solana wallet address" aria-label="Full Solana wallet address"><button id="sel-find">look up</button></div>
  <div id="sel-rows" aria-live="polite"></div>${block('scores')}
  <h2>Markets under review</h2><p>The current sample rotates. An enrollment keeps the rule and swap recorded when the wallet joined.</p>${watch.overview()}</div>`;
  const box=page.querySelector('#sel-rows'),filter=page.querySelector('#sel-channel'),input=page.querySelector('#sel-wallet');
  let pos=0,seq=0,wallet='';
  async function load(){
   const id=active(),k=++seq;
   if(wallet&&!HZ.mint(wallet)){box.textContent='Enter the full wallet address.';return}
   if(!id){box.textContent='No official campaign yet. Public market matches are excluded.';return}
   const q='order=slot.desc,signature.asc&limit=21&offset='+pos+(filter.value?'&channel=eq.'+filter.value:'')+(wallet?'&signer=eq.'+wallet:'');
   try{
    const rows=await read('hz_decisions',id,q);
    if(!box.isConnected||seq!==k||id!==active())return;
    const body=rows.slice(0,20).map(r=>[tx(r.signature,stamp(Date.parse(r.block_time))),addr(r.signer),channel(r.channel),pool(r),tx(r.source_tx,r.buys+' buys · '+r.sells+' sells'),r.delivery?tx(r.delivery,'delivered'):'queued',tx(r.purchase,'purchase'),r.closed_at?(r.bought?'verified buy':'none observed'):r.delivery?'observing':'—']);
    const html=(body.length?table(['join UTC','wallet','signal','external mint','last swap','delivery','later buy','7 days'],body):'<p>No records for this selection.</p>')+
     `<div class="actions"><button id="sel-prev" ${pos?'':'disabled'}>prev</button>page ${1+pos/20}<button id="sel-next" ${rows.length>20?'':'disabled'}>next</button></div>`;
    const left=box.querySelector('.scroll')?.scrollLeft||0;
    box.innerHTML=html;
    if(left&&body.length)box.querySelector('.scroll').scrollLeft=left;
    box.querySelector('#sel-next').onclick=()=>{pos+=20;load()};
    box.querySelector('#sel-prev').onclick=()=>{pos=Math.max(0,pos-20);load()}
   }catch{if(seq===k)box.textContent='Log unavailable. Retrying automatically.'}
  }
  const search=()=>{wallet=input.value.trim();pos=0;load()};
  filter.onchange=search;input.onkeydown=e=>{if(e.key==='Enter')search()};
  page.querySelector('#sel-find').onclick=search;
  box.reload=load;load();sync();watch.read()
 }
 function refresh(){
  if(document.hidden)return;
  const box=document.querySelector('#sel-rows');
  if(box)box.reload();
  if(document.querySelector('[data-selection]'))sync()
 }
 setInterval(refresh,15000);document.addEventListener('visibilitychange',refresh);
 return {route,block,sync,refresh}
}
