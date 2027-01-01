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
const icon=()=>'<span class="badge"><img src="hostzero.png" alt=""></span>';
const all=()=>state.list.flatMap(m=>m.rows||[]).sort((a,b)=>b.time-a.time);
const focused=()=>state.list[state.index];
const periodButtons=()=>[1,5,15,60].map(n=>`<button data-tf="${n}" class="${state.period===n?'on':''}">${n===60?'1m':n+'s'}</button>`).join('');
let update=()=>{};
const channels=['overview','net flow','repeat buyers','active wallets','swaps','USD price','buy volume','sell volume'];
const units=['','SOL','wallets','wallets','fills','USD','SOL','SOL'];
const descriptions=['Wallet connections to the official HostZero pool.','Buy volume minus sell volume, measured in SOL.','Distinct wallets with at least two buy fills in the window.','Distinct addresses observed on either side of a swap.','Number of individual swap fills in the window.','Last observed execution price in USD.','SOL spent acquiring HostZero.','SOL received selling HostZero.'];
function metrics(rows){
 const {wallets,buys,sells}=HZ.rollup(rows);
 return [wallets.length,buys-sells,wallets.filter(w=>w.buys>1).length,wallets.length,rows.length,rows[0]?.price,buys,sells];
}
function value(i,n){return n==null?'—':i===5?usd(n):[1,6,7].includes(i)?sol(n)+' SOL':num(n)}
let cycle=0,feedMode='infections',primary='map';
function applyConfig(row){
 const next=row.mint||'',changed=cfg.mint!==next;
 cfg.x=row.handle||'';cfg.mint=next;
 const el=$('#ca');
 el.innerHTML=next?`<span>CA: </span><button id="copyMint" title="${next}" aria-label="Copy full HostZero contract address">${short(next)} copy</button>`:'CA: <b>TBA</b>';
 if(next){
  const btn=$('#copyMint');
  btn.onclick=async()=>{try{await navigator.clipboard.writeText(next);btn.textContent='copied';setTimeout(()=>btn.textContent=short(next)+' copy',1400)}catch{window.prompt('HostZero mint',next)}}
 }
 $('#social').innerHTML=/^[A-Za-z0-9_]{1,15}$/.test(cfg.x)?ext('https://x.com/'+cfg.x,'X'):'X: <b>TBA</b>';
 if(!changed)return;
 logState.q='';logState.filter='all';logState.page=0;
 cycle++;Object.assign(state,{list:[],record:null,error:'',busy:false,updated:0,index:0});
 filters.query='';filters.side='all';filters.web=null;filters.multi=false;
 primary=next?'price':'map';
 if(!['ads','launch'].includes(view)||part==='all')render();
 if(next)pull()
}
function receive(payload){
 const data=HZ.dashboard(payload,cfg.mint);
 if(!data&&payload)return;
 if(!state.record&&!data)return;
 state.record=data;
 if(['launch','ads'].includes(view)&&part!=='all'||['docs','how','privacy','terms'].includes(view))return;
 if(view==='infections'||view==='archive'&&part==='infected'){refreshLedger?.();return}
 if(['holders','archive','pad','ads'].includes(view)){
  if(!page.querySelector('input:focus,select:focus'))render();
 }else update()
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
 <p>One wallet counts once, at its first confirmed HostZero delivery. Look up an address to see why it was selected and what happened next. ${link('docs/infections','counting rules')}</p>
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
  $('#inbox').innerHTML=table(['first delivery · UTC','wallet','generation','agent','outcome','selection reason','transaction'],match.slice(logState.page*25,logState.page*25+25).map(r=>[eventTime(r),walletLink(r.wallet),esc(r.generation??'—'),esc(r.agent||'—'),'<em>'+outcomeLabel(r)+'</em>',esc(r.reason||'—'),receipt(r)]))+(match.length?'':`<p class="quiet">${rows.length?'No matches. Try another address or filter.':'No confirmed HostZero deliveries recorded.'}</p>`);
  $('#pages').innerHTML=pages>1?`<button id="prev" ${logState.page?'':'disabled'}>previous</button> ${logState.page+1} / ${pages} <button id="next" ${logState.page+1<pages?'':'disabled'}>next</button>`:'';
  if(pages>1){$('#prev').onclick=()=>{logState.page--;draw()};$('#next').onclick=()=>{logState.page++;draw()}}
  $('#ins-dl').disabled=!match.length;$('#ins-dl').onclick=()=>download('HostZero-infections',match)
 }
 q.oninput=()=>{logState.q=q.value;logState.page=0;draw()};sort.onchange=()=>{logState.sort=sort.value;logState.page=0;draw()};
 refreshLedger=draw;stop.push(()=>{refreshLedger=null});draw()
}
function wallet(){
 const rows=infectionRows(),events=(state.record?.events||[]).filter(x=>x.finalized===true&&x.wallet===part&&HZ.sig(x.signature));
 const hit=rows.find(x=>x.wallet===part),children=rows.filter(x=>x.parent===part&&x.accepted===true);
 const swaps=all().filter(x=>x.wallet===part);
 if(!HZ.mint(part)||(!events.length&&!swaps.length&&!children.length)){page.innerHTML=`<p>No verified HostZero history for this address. ${link('infections','all infections')}</p>`;return}
 page.innerHTML=`<div class="arch"><div class="big">Wallet / ${addr(part)}</div><p>${esc(part)}</p>
 <div class="research"><section><h2>First delivery</h2>${hit?eventTime(hit)+' · '+receipt(hit):'No delivery recorded.'}</section>
 <section><h2>Selected by</h2>${esc(hit?.agent||'—')} · ${esc(hit?.reason||'No selection note.')}</section>
 <section><h2>Outcome</h2>${hit?outcomeLabel(hit):'—'}${hit?.outcome==='bought'?' · '+ext('https://solscan.io/tx/'+hit.purchaseSignature,'purchase proof'):''} · ${num(children.length)} confirmed children</section></div>
 <h2>Branch</h2><p>${hit?.accepted===true&&HZ.mint(hit.parent)?walletLink(hit.parent)+' → ':''}<b>${short(part)}</b> ${children.length?' → '+children.map(c=>walletLink(c.wallet)).join(' · '):''}</p>
 <h2>Events</h2>${table(['event','generation','agent','transaction'],events.map(r=>[esc(r.kind),esc(r.generation??'—'),esc(r.agent||'—'),receipt(r)]))}
 <h2>Recent swaps</h2>${ledgerRows(swaps)}<p>${link('infections','all infections')} · ${link('web/'+part,'wallet map')}</p></div>`
}
function infectionFeed(){
 const list=infectionRows();
 return table(['UTC','recipient','agent','outcome','proof'],list.slice(0,24).map(r=>[Number.isFinite(r.at)?time(r.at):'—',walletLink(r.wallet),esc(r.agent||'—'),outcomeLabel(r),receipt(r)]))
}
function activityRail(){
 const rows=infectionRows(),n=k=>rows.filter(x=>x.outcome===k).length;
 return `<div class="rail"><div><b>01</b> Received <em>${rows.length}</em><p>First confirmed delivery to a wallet.</p></div>
 <div><b>02</b> Bought more <em>${n('bought')}</em><p>A later buy on the same mint.</p></div>
 <div><b>03</b> Passed it on <em>${new Set(rows.filter(r=>r.accepted===true&&HZ.mint(r.parent)).map(r=>r.parent)).size}</em><p>An invitation led to a new host.</p></div></div>`
}

const captions=['overview','buy SOL − sell SOL','two or more buy fills','distinct addresses','buys + sells','latest execution','SOL spent','SOL received'];
function glyph(c,w,h,k){
 const cx=w/2,cy=h/2,scale=Math.min(w/42,h/12);
 c.save();c.font='bold '+Math.max(6,scale*1.22)+'px monospace';
 for(let x=-19;x<=19;x++)for(let y=-5;y<=5;y++){
  let q=0;const ax=Math.abs(x),ay=Math.abs(y),radius=Math.hypot(x,y);
  switch(k){
   case 1:q=(ax<15&&ay===2)||(ax>11&&ax<=15&&Math.abs(y-(x>0?-2:2))===15-ax)?1:0;if(ax===15&&ay===2)q=2;break;
   case 2:q=Math.abs(Math.hypot((ax-5)*.8,y)-4)<.65?1:0;if(ax===5&&ay===4&&x*y>0)q=2;break;
   case 3:q=(Math.abs(Math.hypot(ax-10,y)-2)<.65||Math.abs(radius-4)<.7||(!y&&ax<8))?1:0;if(!y&&[0,10].includes(ax))q=2;break;
   case 4:q=(ax<=15&&(Math.abs(y-3*Math.sin(x*.42))<.6||Math.abs(y+3*Math.sin(x*.42))<.6||(x%3===0&&ay<Math.abs(3*Math.sin(x*.42)))))?1:0;if(!y&&ax%7===0)q=2;break;
   case 5:q=(Math.abs(Math.hypot(x*.57,y)-4)<.52||(!x&&ay<=5)||(!y&&ax<11))?1:0;if(radius<2)q=2;break;
   case 6:case 7:{const a=k===6?15-ax:ax;q=((a%5===0&&ay<=4)||(a%5===4-ay&&ay<4))&&ax<=15?1:0;if((k===6?ax===0:ax===15)&&!y)q=2;break}
  }
  if(q)text(c,q===2?'◆':(x+y)%3?'#':'+',cx+x*scale,cy+y*scale*1.03,q===2?red:'#aaa','center')
 }
 c.restore()
}
function drawPath(el){
 const rows=infectionRows();
 const roots=rows.filter(r=>r.accepted===true&&HZ.mint(r.parent));
 const lookup=new Map(roots.map(r=>[r.wallet,r.parent]));
 let points=[];
 const art=new Image();art.src='hostzero.png';
 const paint=canvas(el,(c,w,h)=>{
  const cy=h*.49,small=w<450;
  points=[];c.font=(small?'10':'12')+'px monospace';
  text(c,roots.length?'ACCEPTED INVITATIONS':'HOW AN INFECTION SPREADS',7,14,gray);
  text(c,roots.length?num(roots.length)+' edges':'mechanism',w-8,14,red,'right');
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
  const xpos=[.11,.37,.63,.89].map(x=>x*w),gap=Math.min(47,h*.15);
  const wire=(i,y1,y2,col)=>{
   const a=xpos[i],b=xpos[i+1],mid=(a+b)/2;
   c.beginPath();c.moveTo(a,y1);c.bezierCurveTo(mid,y1,mid,y2,b,y2);c.strokeStyle=col;c.stroke();
  };
  wire(0,cy,cy-1.18*gap,'#aaa');wire(0,cy,cy+1.18*gap,'#777');
  for(const sign of [-1,1]){
   const ya=cy+sign*1.18*gap;
   wire(1,ya,ya,'#777');
   for(const s of [-1,1])wire(2,ya,ya+s*gap*.54,'#555')
  }
  function node(x,y,size,ink,letter){
   c.fillStyle='#000';c.fillRect(x-size,y-size,2*size,2*size);
   c.strokeStyle=ink;c.strokeRect(x-size+.5,y-size+.5,2*size,2*size);
   text(c,letter,x,y,ink,'center')
  }
  const side=small?40:64;c.fillStyle='#000';c.fillRect(xpos[0]-side/2,cy-side/2,side,side);
  if(art.naturalWidth)c.drawImage(art,xpos[0]-side/2,cy-side/2,side,side);
  for(const s of [-1,1]){
   const y=cy+s*1.18*gap;
   node(xpos[1],y,10,red,'+');node(xpos[2],y,10,'#ffd000','↗');
   for(const t of [-1,1])node(xpos[3],y+t*gap*.54,5,'#ccc','·')
  }
  ;['seed','delivery','accept','invite'].forEach((v,i)=>text(c,v,xpos[i],h-15,i===1?red:white,'center'))
 });
 art.onload=paint;stop.push(()=>{art.onload=null});
 el.onclick=e=>{const p=points.find(a=>Math.hypot(e.offsetX-a.x,e.offsetY-a.y)<10);location.hash=p?'/w/'+p.id:'/infections'}
}
function annotations(c,w,bins,x,top,bottom){
 const events=infectionRows().filter(r=>Number.isFinite(r.at));if(!events.length)return;
 const hits=new Map();
 for(const r of events){const i=bins.findIndex(b=>r.at>=b.t&&r.at<b.t+state.period*1000);if(i>=0)hits.set(i,(hits.get(i)||0)+1)}
 for(const [i,count] of hits){const p=x(i);line(c,p,top,p,bottom,'#8c2727');text(c,'◆'+count,p,top+5,red,'center')}
}

function header(){
 const rows=all(),stats=rows.length?metrics(rows):[];
 const tabs=[['','HostZero'],...channels.map((_,i)=>['HZ.'+i,'HZ.'+i+' <em>'+(stats.length?value(i,stats[i]):'')+'</em>'])];
 const right=[['trades','trades'],['web','web'],['archive','archive'],['training','training']];
 const nav=[['','terminal'],['infections','infections'],['holders','holders'],['launch','launchpad'],['ads','campaigns'],['how','how it works'],['docs','docs'],['self','self-portrait']];
 const sec=({w:'infections',pad:'launch',terms:'docs',privacy:'docs'})[view];
 const section=typeof sec==='string'?sec:(nav.find(x=>x[0]===view)?.[0]||'');
 const group=({infections:[['infections','all infections'],['archive','event archive'],['training','results'],['web','wallet map']],launch:[['launch','+ launch a coin'],['pad','all coins'],['launch/drafts','my drafts']],ads:[['ads','+ run a campaign'],['ads/all','all campaigns'],['ads/drafts','my plans']],docs:[['docs','docs'],['terms','terms'],['privacy','privacy']],holders:[['holders','holders'],['holders/chart','growth'],['holders/lookup','wallet lookup']]})[section];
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
 document.title='HostZero'+(view?' · '+(group?.find(x=>x[0]===key)?.[1]||view.slice(0,20)):'');
}
function poolUrl(m){return 'https://www.geckoterminal.com/solana/pools/'+m.pool}
async function pull(){
 if(state.busy||document.hidden)return;
 state.busy=true;const token=cycle;
 try{
  const now=Date.now();
  if(cfg.api)fetch(cfg.api+'/v1/dashboard',{signal:AbortSignal.timeout(8000),cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(token===cycle)receive(d)}).catch(()=>{});
  if(!HZ.mint(cfg.mint))return;
  if(!focused()||now-state.updated>135000){
   const data=await HZ.pub('tokens/'+cfg.mint+'/pools?include=base_token,quote_token');
   if(token!==cycle)return;
   const match=HZ.official(data,cfg.mint);
   if(!match){state.list=[];state.error='Waiting for a verified HostZero / SOL pool.';return}
   const previous=focused();
   state.list=[{...match,rows:previous?.pool===match.pool?previous.rows:[]}];
   state.updated=now;
  }
  const m=focused();
  const response=await HZ.pub('pools/'+m.pool+'/trades');
  if(token!==cycle)return;
  m.rows=HZ.parse(response.data,m);state.error='';
 }catch{if(token===cycle)state.error='HostZero feed delayed. Retrying automatically.'}
 finally{if(token!==cycle)return;state.busy=false;if(HZ.mint(cfg.mint)){header();update()}}
}
function drawBars(el,m,small=false){
 let hover=-1;
 const paint=canvas(el,(c,w,h)=>{
  const rows=m?.rows||[],bins=HZ.candles(rows,small?5:state.period).slice(-Math.max(16,Math.floor((w-(small?20:70))/(small?6:8))));
  const pad=small?4:8,r=w-(small?4:Math.min(102,w*.25)),bottom=h-(small?4:22),top=small?7:28;
  const low=Math.min(...bins.map(b=>b.l)),high=Math.max(...bins.map(b=>b.h)),span=(high-low)||low*.001;
  const step=(r-pad)/Math.max(1,bins.length),x=i=>pad+(i+.5)*step,y=v=>top+(high-v+(high===low?span/2:0))*(bottom-top)*.63/span;
  if(!small)for(let i=0;i<=4;i++){const yy=top+(bottom-top)*.63*i/4;line(c,pad,yy,r,yy,'#202020');if(bins.length&&high>low)text(c,usd(high-span*i/4),r+6,yy)}
  if(!bins.length){
   for(let i=0;i<=8;i++)line(c,pad+i*(r-pad)/8,top,pad+i*(r-pad)/8,bottom,'#151515');
   line(c,pad,bottom,r,bottom,'#333');
   text(c,'HOSTZERO / USD',pad,12,white);text(c,'VOL · SOL',pad,bottom-10,gray);text(c,cfg.mint?'Awaiting indexed swaps':'Awaiting the official mint',(pad+r)/2,h*.43,gray,'center');text(c,state.period+'s  UTC',w-8,h-10,gray,'right');return
  }
  const max=Math.max(...bins.map(b=>b.b+b.s));
  if(small)c.font='10px monospace';
  bins.forEach((b,i)=>{
   const xx=x(i),bw=Math.max(1,Math.min(10,step*.68)),v=(b.b+b.s)/max;
   const active=i===hover;
   if(small){
    const n=Math.max(1,Math.round(Math.pow(v,.36)*(h*.82)/9));
    for(let j=0;j<n;j++)text(c,j===n-1&&v>.76?'▲':j<(b.b/(b.b+b.s))*n?'○':'×',xx,bottom-5-j*9,j===n-1&&v>.76?'#ffcf00':j<(b.b/(b.b+b.s))*n?'#aaa':'#fb423c','center');
    if(i)line(c,x(i-1),y(bins[i-1].c),xx,y(b.c),'#fff');
   }else{
    const col=b.c>=b.o?'#efefef':'#ff4136';
    line(c,xx,y(b.h),xx,y(b.l),col);c.fillStyle=col;c.fillRect(xx-bw/2,Math.min(y(b.o),y(b.c)),bw,Math.max(1,Math.abs(y(b.o)-y(b.c))));
    c.fillStyle='#737373';c.fillRect(xx-bw/2,bottom,bw,-v*h*.21);
    c.fillStyle=red;c.fillRect(xx-bw/2,bottom,bw,-b.s/max*h*.21);
    if(i%Math.max(1,Math.ceil(91/step))===0)text(c,time(b.t),Math.max(30,xx),h-8,gray,'center');
    if(active)line(c,xx,top,xx,bottom,'#777');
   }
  });
  if(!small){
   annotations(c,w,bins,x,top,bottom);
   const b=bins[hover]||bins.at(-1);
   const caption=time(b.t)+' UTC  '+usd(b.c)+'  ·  '+b.n+' swaps  ·  '+sol(b.b+b.s)+' SOL';
   text(c,w<465?caption.split('  ·  ')[0]:caption,pad,12,white);
   c.setLineDash([3,4]);line(c,pad,y(b.c),r,y(b.c),'#999');c.setLineDash([]);
   el.onpointermove=e=>{const i=Math.floor((e.offsetX-pad)/step);if(i!==hover){hover=i;paint()}};
   el.onpointerleave=()=>{hover=-1;paint()}
  }
 })
}
function ledgerRows(rows,wide=false){
 return table(wide?['time UTC','wallet','side','coin','SOL','USD price','source']:['time UTC','trade','SOL','USD price','wallet'],rows.map(r=>[tx(r),...(wide?[addr(r.wallet)]:[]),r.buy?'<b>buy</b>':'<em>sell</em>',...(wide?[icon(state.list.find(m=>m.mint===r.market))+r.symbol]:[]),sol(r.sol),usd(r.price),wide?ext('https://solscan.io/tx/'+r.signature,'Solscan'):addr(r.wallet)]))
}
function banner(){
 return `<p class="d note">${state.error||(!HZ.mint(cfg.mint)?'HostZero / SOL · CA: TBA':!all().length?'Waiting for HostZero swaps.':'HostZero / SOL · latest swaps · UTC · '+ext(poolUrl(focused()),'GeckoTerminal'))}</p>`
}
function live(draw){
 let unload=()=>{};
 update=()=>{
  if(page.querySelector('input:focus,select:focus')&&page.querySelector('#ledger tbody tr,#list tbody tr'))return;
  const pos=[...page.querySelectorAll('.scroll')].map(x=>[x.scrollTop,x.scrollLeft]);
  unload();const at=stop.length;
  draw();const ends=stop.splice(at);unload=()=>ends.forEach(f=>f());
  $$('#page .scroll').forEach((el,i)=>{if(pos[i]){el.scrollTop=pos[i][0];el.scrollLeft=pos[i][1]}});
 };
 stop.push(()=>{unload();update=()=>{}});update()
}
function charts(m){
 const hits=infectionRows(),fills=m?.rows||[];
 return `<div class="chart"><div class="cap">${icon()}<b>HostZero</b>
 <span class="tf"><button data-chart="map" class="${primary==='map'?'on':''}">spread</button><button data-chart="price" class="${primary==='price'?'on':''}">price</button></span>
 <span class="tf periods">${periodButtons()}</span><span class="e hide">${m?.price?usd(m.rows[0]?.price||m.price) :'price in USD'}</span></div>
 <div class="cv"><canvas id="market" aria-label="HostZero price and infection markers"></canvas><canvas id="spread" aria-label="HostZero transmission paths"></canvas></div></div>
 <div class="feed"><div class="cap"><span class="tf"><button data-log="infections" class="${feedMode==='infections'?'on':''}">infections</button><button data-log="trades" class="${feedMode==='trades'?'on':''}">trades</button></span><span class="e">${link(feedMode,'view all')}</span></div>
 <div class="rows">${feedMode==='infections'?infectionFeed():ledgerRows(fills)}${feedMode==='infections'&&!hits.length?activityRail():feedMode==='trades'&&!fills.length?`<div class="trade-wait">HostZero / SOL<p>${esc(state.error||(!cfg.mint?'Trading starts with the official mint.':'Waiting for the first indexed swap.'))}</p>${link('docs/markets','price & volume')}</div>`:''}</div></div>`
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
 canvas(el,(c,w,h)=>{
  for(let j=1;j<4;j++)line(c,3,h*j/4,w-3,h*j/4,'#1e1e1e');
  for(let j=1;j<8;j++)line(c,w*j/8,4,w*j/8,h-4,'#161616');
  const values=points.slice(-Math.floor(w/7)).map(p=>p.values[index]);
  if(!values.length){glyph(c,w,h,index);return}
  const max=Math.max(...values,0),min=Math.min(...values,0),range=max-min||1;
  const y=v=>h-9-(v-min)/range*(h-18);
  let prev;
  values.forEach((v,k)=>{
   const x=w-8-(values.length-1-k)*7,yy=y(v);
   if(prev)line(c,prev[0],prev[1],x,yy,'#ddd');
   for(let z=y(0);Math.abs(yy-z)>7;z+=yy>z?8:-8)text(c,'○',x,z,v<0?'#ab3630':'#787878','center');
   c.fillStyle=v<0?red:'#fff';c.fillRect(x-1,yy-1,3,3);prev=[x,yy]
  })
 })
}
function home(){
 const market=focused(),rows=all(),stats=rows.length?metrics(rows):[],points=series(rows),d=state.record?.metrics||{};
 const hits=infectionRows(),count=k=>hits.filter(r=>r.outcome===k).length;
 page.innerHTML=`<div class="home terminal">
 <header><div><div class="big inf1">${link('infections',num(hits.length)+' wallets infected','headline')} with HostZero</div>
 <div class="inf2 d">creator rewards: <b>${esc(d.rewardsSol??'—')} SOL</b> since launch · <b>${count('bought')}</b> bought more</div>
 <p class="d">One wallet. How far can it spread? Follow each delivery, purchase and invitation. ${link('how','how it works')}</p></div>
 <div class="price"><span>one infection　${link('docs/money','details')}</span><b>${esc(d.costSol??'—')} SOL</b><span>confirmed hosts　${link('holders','holders')}</span><b>${esc(d.hosts??'—')}</b><span>market cap</span><b>${market?.cap?'$'+compact(market.cap):'— USD'}</b></div></header>
 ${charts(market)}
 <div class="key d"><b>HostZero signals</b> · 5s windows　<em>◆</em> delivery　<span class="y">↗</span> accepted invitation　<span class="e">${link('pad','project launches')} · ${link('web','wallet map')}</span></div>
 <div class="wins scan"><a class="win" href="#/HZ.0"><div class="h"><b>HZ.0</b> coordinator <em>network</em></div>
 <div class="brief"><b>Follow the first wallet.</b><p>Verified deliveries　<em>${hits.length}</em><br>Still holding　${count('holding')}<br>Exited　${count('exited')}</p></div>
 <div class="foot">selection log <b>inspect</b></div></a>
 ${channels.slice(1).map((title,j)=>`<a class="win" href="#/HZ.${j+1}"><div class="h"><b>HZ.${j+1}</b><span class="cut1">${title}</span><em>${stats.length?value(j+1,stats[j+1]):units[j+1]}</em></div>
 <div class="poolpick"><span class="str">${icon()}<b>HostZero</b><span>${rows.length?time(rows[0].time)+' UTC':'signal key'}</span></span>
 <canvas data-metric="${j+1}" aria-label="HostZero ${title}"></canvas></div>
 <div class="foot">${captions[j+1]}<b>inspect</b></div></a>`).join('')}</div></div>${banner()}`;
 mount(market);$$('[data-metric]').forEach(el=>trace(el,points,+el.dataset.metric))
}

const sol=x=>Number(x.toPrecision(4)).toString();
function trades(){
 const rows=all();
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(rows.length)} HostZero swaps</em> on Solana</div>${banner()}
 <div class="actions"><input id="query" type="search" placeholder="wallet, ticker, mint or signature" aria-label="search trades"><select id="side" aria-label="side"><option>all</option><option>buy</option><option>sell</option></select><button id="export">export JSON</button><span id="count"></span></div><div id="ledger"></div></div>`;
 const run=()=>{const q=$('#query').value.toLowerCase(),f=$('#side').value;const found=rows.filter(r=>(f==='all'||(r.buy?'buy':'sell')===f)&&[r.wallet,r.symbol,r.market,r.signature].some(v=>v.toLowerCase().includes(q)));$('#count').textContent=found.length+' matches';$('#ledger').innerHTML=ledgerRows(found,true);$('#export').onclick=()=>download('HostZero-swaps',found)};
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
 const checks=(state.record?.decisions||[]).filter(r=>i===0||r.agent==='HZ.'+i),delivery=infectionRows().filter(r=>!i||r.agent==='HZ.'+i);
 return `<div class="decision"><div class="actions"><b>${i?'HZ.'+i:'All agents'} / selection record</b>
 <span>${checks.length} reviews · <em>${delivery.length} infected</em> · ${delivery.filter(r=>r.outcome==='bought').length} bought more</span>${link('infections','inspect deliveries')}</div>
 ${table(['reviewed UTC','agent','wallet','decision','reason','proof'],checks.map(r=>[stamp(Date.parse(r.time)),esc(r.agent),addr(r.wallet),esc(r.decision),esc(r.reason),HZ.sig(r.signature)?receipt(r):'—']))}
 ${checks.length?'':'<p class="d">No selection records published for this signal.</p>'}</div>`
}
function coordinator(){
 const hits=infectionRows(),groups=channels.slice(1).map((c,j)=>{
  const id='HZ.'+(j+1),rec=hits.filter(h=>h.agent===id);
  return [link(id,id),c,num(rec.length),num(rec.filter(h=>h.outcome==='bought').length),num(rec.filter(h=>h.outcome==='holding').length)]
 });
 page.innerHTML=`<div class="arch"><div class="big"><em>HZ.0</em> / coordinator</div><p>${policies[0][1]} ${link('training','review performance')}</p>
 <div class="hz-split"><div>${table(['window','signal','infected','bought more','holding'],groups)}</div>
 <div class="detail"><h2>How a wallet enters the count</h2><p>1. A signal points to an address.</p><p>2. A selection record explains the decision.</p><p>3. The first confirmed delivery adds the wallet. Later buys and exits change its outcome.</p>${link('infections','all infections')} · ${link('archive','event archive')}</div></div>
 ${agentLog(0)}</div>`
}


function agent(i){
 if(!i)return coordinator();
 const m=focused(),rows=all(),points=series(rows);
 page.innerHTML=`<div class="arch"><div class="big">${icon()} <em>HZ.${i}</em> · HostZero / ${channels[i]}</div>
 <p>${policies[i][1]} Each point covers five seconds. ${link('docs/agents','measurement rules')}</p>
 <div class="hz-split"><div><div class="graph"><canvas id="trace" aria-label="HostZero activity"></canvas></div>
 <p>Latest ${' · ' + (points.length?value(i,points.at(-1).values[i]):'Awaiting swaps')} · ${link('trades','inspect swaps')}</p></div>
 <div id="list">${table(['interval UTC',channels[i]],points.slice().reverse().map(p=>[time(p.t),value(i,p.values[i])]))}</div></div>
 ${agentLog(i)}<h2>HostZero wallet activity</h2>${table(['wallet','first seen UTC','last seen UTC','buys','sells','explore'],HZ.rollup(rows).wallets.map(w=>[addr(w.wallet),time(w.first),time(w.last),w.buys,w.sells,link('web/'+w.wallet,'connections')]))}${banner()}</div>`;
 trace($('#trace'),points,i)
}
function web(){
 const rows=all(),list=HZ.rollup(rows).wallets.sort((a,b)=>b.buys+b.sells-a.buys-a.sells);
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(list.length)} wallets</em> trading HostZero</div>
 <p>Each line connects a wallet to the HostZero pool. Gold marks repeat buyers. ${link('archive','event archive')}</p>
 <div class="actions"><input id="lookup" type="search" aria-label="wallet search" placeholder="find a wallet"><button id="multi">repeat buyers</button><button id="every">all wallets</button><span id="total"></span></div>
 <div class="hz-split"><div class="graph tall"><canvas id="web" aria-label="HostZero wallet map"></canvas></div><div id="list"></div></div>${banner()}</div>`;
 const q=$('#lookup');q.value=filters.web??(HZ.mint(part)?part:'');
 let subset=[],points=[];
 const el=$('#web'),paint=canvas(el,(c,w,h)=>{
  const positions=new Map(state.list.map((m,i)=>[m.mint,[w/2,(i+1)*h/(state.list.length+1)]]));
  if(!rows.length){
   glyph(c,w,Math.min(220,h),3);text(c,'HostZero / wallet map',w/2,h*.63,white,'center');
   text(c,'Awaiting the first trading wallet',w/2,h*.63+24,gray,'center')
  }
  const visible=subset.slice(0,200);
  points=visible.map((n,i)=>{
   const a=i*2.399963,r=.14+.34*Math.sqrt((i+1)/visible.length);
   const x=w*(.5+r*Math.cos(a)),y=h*(.5+r*Math.sin(a));
   n.markets.forEach(k=>line(c,x,y,...positions.get(k),n.buys>1?'#aa3228':'#333'));return {n,x,y}
  });
  for(const {n,x,y} of points){c.fillStyle=n.buys>1?'#ffce00':'#ccc';c.fillRect(x-2,y-2,4,4)}
  state.list.forEach(m=>{const [x,y]=positions.get(m.mint);c.fillStyle='#000';c.fillRect(x-50,y-9,100,18);text(c,"HostZero",x,y,red,'center')})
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
 return [link('HZ.2',icon(m)+'HostZero'),num(buyers.length),repeat.length,buyers.length?num(repeat.length*100/buyers.length)+'%':'—',num(buys),num(sells),num(buys-sells)]});
 page.innerHTML=`<div class="arch"><div class="big">Which buyers <em>come back?</em></div>
 <p>Review repeat purchases in the latest HostZero swaps. One wallet can place multiple orders in a single transaction.</p>
 ${table(['pool','buyers','repeat','share','buy SOL','sell SOL','net SOL'],report)}
 <div class="hz-split"><div><h2>How to read the results</h2><p>Repeat share counts wallets with two or more buy fills divided by wallets with at least one buy fill. An active wallet can be automated.</p><p>For HostZero campaigns, the meaningful test is whether a delivered token leads to a voluntary purchase. This table covers the official mint only.</p>${link('docs/training','measurement rules')}</div>
 <div><h2>Campaign outcomes</h2>${table(['campaign','delivered','bought again'],(state.record?.outcomes||[]).map(r=>[esc(r.name),esc(r.delivered),esc(r.repeat)]))}${!state.record?.outcomes?.length?'<p>No verified results.</p>':''}</div></div>${banner()}</div>`
}

function drafts(type){
 const plans=read(type),coin=type==='launch';
 page.innerHTML=`<div class="arch"><div class="big">Your ${coin?'coin drafts':'campaign plans'}</div><p>Only saved in this browser. ${link(type,coin?'prepare another coin':'plan a campaign')}</p><div id="items"></div></div>`;
 $('#items').innerHTML=plans.length?table(['saved','name','audience','actions'],plans.map((r,i)=>[esc(r.date.slice(0,10)),esc(r.name),esc(r.audience),`<button data-edit="${i}">edit</button> <button data-dl="${i}">export</button> <button data-del="${i}">delete</button>`])):'<p class="d">No saved drafts yet.</p>';
 $$('[data-edit]').forEach(el=>el.onclick=()=>location.hash='/'+type+'/edit/'+el.dataset.edit);
 $$('[data-dl]').forEach(el=>el.onclick=()=>download('HostZero-'+type,plans[el.dataset.dl]));
 $$('[data-del]').forEach(el=>el.onclick=()=>{if(confirm('Delete this draft from this browser?')){plans.splice(+el.dataset.del,1);save(type,plans);render()}});
}
function review(key,row){
 const box=document.createElement('dialog');box.className='review';document.body.append(box);
 box.innerHTML=`<div class="cap"><b>Review / ${key==='launch'?'launch':'campaign'}</b><button class="e">close</button></div>
 ${table([],Object.entries(row).filter(([k])=>k!=='image').map(([k,v])=>[esc(k),esc(v)||'—']))}
 <p role="status">${cfg.api?'Submit this package for review. No transaction will be signed.':'Submission service is not connected. Export the complete package or keep it in my drafts.'}</p>
 <div class="actions"><button data-download>export JSON</button>${cfg.api?'<button class="act" data-send>submit request</button>':''}</div>`;
 box.querySelector('button').onclick=()=>box.close();box.onclose=()=>box.remove();
 stop.push(()=>box.remove());box.showModal();
 box.querySelector('[data-download]').onclick=()=>download('HostZero-'+key,row);
 const send=box.querySelector('[data-send]'),msg=box.querySelector('[role=status]'),id=crypto.randomUUID();
 if(send)send.onclick=async()=>{
  send.disabled=true;msg.textContent='Submitting…';
  try{
   const r=await fetch(cfg.api+'/v1/'+(key==='launch'?'launches':'campaigns'),{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':id},body:JSON.stringify(row),signal:AbortSignal.timeout(15000)});
   const response=await r.json();if(!r.ok||!response.requestId)throw Error();
   msg.textContent='Request received · '+response.requestId;
  }catch{msg.textContent='No confirmation. Retry this request or export the package.';send.disabled=false}
 }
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
   if(!row.name.trim()){msg.textContent='Enter a name or address.';return}
   if(ev.submitter?.value==='review'){review(key,row);return}
   if(ev.submitter?.value==='export'){download('HostZero-'+key,row);msg.textContent='Draft exported.';return}
   if(existing)plans[i]=row;else plans.unshift(row);
   if(!save(key,plans))throw Error();
   location.hash='/'+key+'/drafts'
  }catch{msg.textContent='Cannot save here. Try exporting the draft instead.'}
 }
}
const actions=`<div class="actions"><button class="act" type="submit" value="review">review</button><button type="submit" value="save">save draft</button><button type="submit" value="export">export JSON</button></div><span id="status" role="status"></span>`;
const target=`<label>who should the agents look for?<textarea name="audience" maxlength="480" rows="3" placeholder="people who return to a token on different days"></textarea></label>`;
function launch(){
 page.innerHTML=`<div><div class="big">Launch a coin with its own <em>infection tree</em></div>
 <div class="launch">
 <section class="lbox"><div class="lh2"><b>1</b><span>prepare your coin here</span></div>
 <form id="plan" autocomplete="off"><div class="lf">${target}
 <div class="fields"><label>name<input name="name" maxlength="32" required placeholder="coin name"></label><label>ticker<input name="symbol" required maxlength="10" pattern="[A-Za-z0-9]{1,10}" placeholder="TICKER"></label></div>
 <label class="hz-file">artwork · up to 1 MB<input name="art" type="file" accept="image/png,image/webp,image/jpeg"><span id="art-label">choose artwork</span></label>
 <label>description<textarea name="description" rows="2" maxlength="500" placeholder="what brings this community together?"></textarea></label>
 <div class="fields">${['website','X','Telegram'].map(k=>`<label>${k}<input type="url" pattern="https://.+" name="${k}" placeholder="https://"></label>`).join('')}</div>
 <div class="fields"><label>pair<select name="pair"><option>SOL</option><option>USDC</option></select></label><label>first buy · SOL<input type="number" name="buy" value="0" min="0" max="100000" step="0.001"></label></div></div>
 <div class="lp"><div class="token-view"><img hidden id="image" alt="Selected artwork"><b id="ticker"></b></div>
 <div id="descr"></div><p class="d">target audience</p><b id="aud"></b><p class="d">planned pair / initial purchase</p><span id="size"></span>
 <p class="d">distribution priority</p><select name="priority"><option>shared interests</option><option>returning buyers</option><option>new buyers</option><option>accepted invitations</option></select>
 <p class="d">contact budget · <output id="prop">80%</output></p><input type="range" min="0" max="100" value="80" name="distribution" aria-label="distribution share"><div class="allocation"><i></i></div><p class="d">red · distribution　white · operating reserve</p><p>Review the mint details and the audience before submission.</p>${actions}
 <p class="d agree">Read the ${link('terms/launch','launch terms')} and ${link('privacy/browser','storage policy')}.</p></div></form></section>
 <section class="lbox"><div class="lh2"><b>2</b><span>already have a token?</span></div><div class="way2"><p>Start with an existing Solana mint and a description of the people you want to reach.</p>
 <ol><li>Set a budget and estimate the cost per contact.</li><li>Choose how to track participation across generations.</li><li>Review the distribution plan and its operating budget.</li></ol>
 <p>${link('ads','create a campaign plan')}</p><hr><p class="d">How a distribution would work</p>
 <p>Creator rewards could fund the next round. The project would pay the costs. Hosts would not grant access to their wallets.</p>
 <p>${link('docs/money','funding rules')} · ${link('pad','all coins')}</p></div></section></div></div>`;
 let url;stop.push(()=>{if(url)URL.revokeObjectURL(url)});
 wireForm('launch',v=>{
  $('#prop').value=v.distribution+'%';$('.allocation i').style.width=v.distribution+'%';
  $('#ticker').textContent='$'+(v.symbol||'TICKER').toUpperCase()+' · '+(v.name||'coin name');
  $('#descr').textContent=v.description;$('#aud').textContent=v.audience||'No preference';$('#size').textContent=v.pair+' / '+v.buy+' SOL';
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
 <label>attribution<select name="attribution"><option>accepted invitations</option><option>AI-selected branches</option></select></label>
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
function listings(coin){
 const key=coin?'launch':'ads',list=(state.record?.[coin?'launches':'campaigns']||[]).filter(r=>HZ.mint(r.mint)&&HZ.sig(r.signature));
 const draw=()=>{
 const match=$('#query').value.toLowerCase(),rs=list.filter(x=>[x.name,x.mint,x.symbol].join(' ').toLowerCase().includes(match));
 $('#ledger').innerHTML=table(['token','mint','first host','hosts','depth','status','proof'],rs.map(r=>[esc(r.name)+' · '+esc(r.symbol),addr(r.mint),HZ.mint(r.root)?addr(r.root):'—',esc(r.hosts),esc(r.depth),esc(r.status),ext('https://solscan.io/tx/'+r.signature,'transaction')]))+(rs.length?'':`<p>No matching HostZero records. ${link(key,coin?'launch a coin':'start a campaign')}</p>`)
 };
 page.innerHTML=`<div class="arch"><div class="big">All ${coin?'coins':'campaigns'} · <em>${list.length} published</em></div><p>Only confirmed HostZero transactions appear here.</p>
 <div class="actions"><input id="query" type="search" aria-label="search" placeholder="name, ticker or mint">${link(key,coin?'+ launch a coin':'+ new campaign')}${link(key+'/drafts',read(key).length+' drafts')}</div><div id="ledger"></div></div>`;
 $('#query').oninput=draw;draw()
}
function records(){
 const holders=view==='holders',d=state.record||{},list=(holders?d.holders||[]:d.events||[]).filter(r=>(holders||r.finalized===true)&&HZ.mint(r.wallet)&&HZ.sig(r.signature));
 const title=holders?'holders':'confirmed events',snap=(d.history||[]).filter(x=>Number.isFinite(x.count)&&Number.isFinite(Date.parse(x.time)));
 page.innerHTML=`<div class="arch"><div class="hz-split"><div><div class="big"><em>${num(list.length)}</em> ${title}</div><p>${holders?'Balances and rewards · '+link('docs/holders','counting rules'):'Follow each distribution from its first transaction. <a href="#/infections">See infected wallets</a>'}</p></div>
 <div>${holders?`<div class="graph trend ${part==='chart'?'wide':''}"><canvas aria-label="Holder history"></canvas></div>${link(part==='chart'?'holders':'holders/chart',part==='chart'?'close chart':'expand chart')}`:link('web','open wallet map')}</div></div>
 <div class="actions"><input id="lookup" placeholder="find a wallet or transaction" type="search" aria-label="find a wallet"><select id="kind" aria-label="filter records"><option>all</option>${[...new Set(list.map(x=>x.kind))].map(x=>'<option>'+esc(x)+'</option>').join('')}</select><button id="export">export CSV</button></div>
 <div class="hz-split"><div id="ledger"></div><div class="detail"><h2>${holders?'Rewards for holders':'Host paths'}</h2>
 ${holders?table(['source','distributed','proof'],(d.rewards||[]).filter(r=>HZ.sig(r.signature)).map(r=>[esc(r.symbol),esc(r.amount),ext('https://solscan.io/tx/'+r.signature,'verify')])):table(['generation','confirmed'],[...new Set(list.map(r=>r.generation))].map(g=>[esc(g),list.filter(r=>r.generation===g).length]))}
 <p class="d">${holders?'A positive balance is a holding. <a href="#/infections">Inspect infected wallets</a> to check later activity.':'A delivery records a transfer. An accepted referral links a host to a parent.'}</p>${link('docs/check','verification guide')}</div></div></div>`;
 if(holders)canvas($('canvas'),(c,w,h)=>{
 if(!snap.length){text(c,'No confirmed supply snapshots',8,h/2);return}
 const max=Math.max(1,...snap.map(x=>x.count));c.fillStyle=red;
 snap.forEach((x,i)=>c.fillRect(i*w/snap.length,h-20,w/snap.length,-x.count/max*(h-30)));text(c,stamp(Date.parse(snap.at(-1).time)),5,h-10)
 });
 const run=()=>{
 const v=$('#lookup').value.toLowerCase(),k=$('#kind').value,rs=list.filter(r=>(k==='all'||r.kind===k)&&[r.wallet,r.signature,r.parent].join(' ').toLowerCase().includes(v));
 $('#ledger').innerHTML=table(holders?['wallet','balance','share','source','rewards','proof']:['wallet','parent','generation','event','proof'],rs.map(r=>[addr(r.wallet),...(holders?[esc(r.balance),esc(r.share),esc(r.kind),esc(r.rewards)]:[HZ.mint(r.parent)?addr(r.parent):'root',esc(r.generation),esc(r.kind)]),ext('https://solscan.io/tx/'+r.signature,'verify')]))+(rs.length?'':'<p>No confirmed records for this selection.</p>');
 $('#export').disabled=!rs.length;$('#export').onclick=()=>download('HostZero-'+view,rs)
 };
 $('#export').textContent='export JSON';$('#kind').onchange=$('#lookup').oninput=run;run();if(part==='lookup')$('#lookup').focus()
}
function portrait(){
 page.innerHTML=`<div class="self"><div class="ptop"><div class="hzportrait"><img src="hostzero.png" alt="HostZero"></div><div><div class="big">HostZero · self-portrait</div><p>One zero, eight spokes. The red slash marks the starting point. Each spoke is a path to another host.</p><a href="hostzero.png" download="HostZero.png">download the logo</a></div></div>
 <section><h2>HostZero in plain text</h2><p>Official HostZero swaps only. Each block represents the SOL volume in a five-second interval, scaled to that pool’s peak.</p><pre id="ascii"></pre><button id="txt">download ASCII</button> · ${link('web','wallet map')}</section></div>`;
 const lines=state.list.map(m=>{const b=HZ.candles(m.rows,5).slice(-70),max=Math.max(...b.map(x=>x.b+x.s));return m.symbol.padEnd(16)+b.map(x=>'▁▂▃▄▅▆▇█'[Math.floor((x.b+x.s)/max*7)]).join('')});
 $('#ascii').textContent=lines.join('\n')||'No swaps recorded.';$('#txt').disabled=!all().length;
 $('#txt').onclick=()=>{const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='HostZero.txt';a.click()}
}
function how(){
 page.innerHTML=`<div class="how"><div class="hero"><div><div class="big">What happens <em>after the airdrop?</em></div>
 <p class="lead">A token can reach thousands of addresses and stop there. HostZero follows the next move. Does the recipient buy more? Does another wallet join?</p>
 <p class="lead">Start with one wallet. Count each verified transfer, then follow the branches that keep growing.</p>
 <p>${link('web','explore HostZero wallets')} · ${link('docs','read the methodology')}</p></div>
 <div class="hzportrait"><img src="hostzero.png" alt="HostZero"></div></div>
 ${steps.map(([title,body,k,t,fields],i)=>`<section><div><h2><u>${i+1}</u><span>${title}</span></h2><p>${body}</p>${link(k,t)}</div><div class="hp"><p class="d">record / ${String(i+1).padStart(2,'0')}</p>${table([],fields.map(x=>x.split('|')))}</div></section>`).join('')}</div>`
}
function render(){
 reset();page.replaceChildren();[view='',part='',sub='']=location.hash.replace(/^#\/?/,'').split('/');
 header();
 const routes={'':home,infections,w:wallet,holders:records,archive:records,trades,web,training,pad:()=>listings(true),self:portrait};
 if(view==='archive'&&part==='infected')infections();
 else if((view==='launch'||view==='ads')&&part==='drafts')drafts(view);
 else if(view==='ads'&&part==='all')listings(false);
 else if(view==='launch')launch();
 else if(view==='ads')campaign();
 else if(['docs','terms','privacy'].includes(view))docs();
 else if(view==='how')how();
 else if(/^HZ\.[0-7]$/.test(view))live(()=>agent(+view.slice(-1)));
 else if(['archive','holders','pad'].includes(view))routes[view]();
 else if(Object.hasOwn(routes,view))live(routes[view]);
 else page.innerHTML=`<p class="big">No HostZero record at this address.</p><p>${link('','return home')}</p>`
}
applyConfig({mint:cfg.mint,handle:cfg.x});
window.addEventListener('hashchange',()=>{scrollTo(0,0);filters.web=null;filters.multi=false;render()});
render();followHostZero(cfg,applyConfig,receive);
function poll(){if(cfg.api||HZ.mint(cfg.mint))pull()}
poll();setInterval(poll,17000);document.addEventListener('visibilitychange',poll)
})();

