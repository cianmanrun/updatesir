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
const cfg=window.HOSTZERO;
const compact=n=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(n);
const usd=n=>'$'+(+n).toLocaleString('en-US',{maximumSignificantDigits:5});
const short=a=>a.slice(0,5)+'…'+a.slice(-4);
const time=t=>new Date(t).toISOString().slice(11,19);
const stamp=t=>new Date(t).toISOString().replace('T',' ').slice(0,19);
const ext=(url,t)=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+t+'</a>';
const tx=r=>ext('https://solscan.io/tx/'+r.signature,time(r.time));
const addr=a=>ext('https://solscan.io/account/'+a,short(a));
const icon=m=>`<span class="badge" aria-hidden="true">${m.symbol[0]}${m.image?'<img referrerpolicy="no-referrer" alt="" src="'+m.image+'">':''}</span>`;
document.addEventListener('error',e=>{if(e.target.matches?.('.badge img'))e.target.remove()},true);
const all=()=>state.list.flatMap(m=>m.rows||[]).sort((a,b)=>b.time-a.time);
const focused=()=>state.list[state.index];
const periodButtons=()=>[1,5,15,60].map(n=>`<button data-tf="${n}" class="${state.period===n?'on':''}">${n===60?'1m':n+'s'}</button>`).join('');
let update=()=>{};
const channels=['overview','order flow','repeat buyers','wallet activity','trade pace','market overlap','buy pressure','sell pressure'];
function header(){
 const list=state.list,rows=all();
 const tabs=[['','HostZero'],...channels.map((_,i)=>['HZ.'+i,'HZ.'+i+' <em>'+(i?(list[i-1]?.symbol||''):num(rows.length))+'</em>'])];
 const right=[['trades','worldwide trades'],['web','web'],['archive','archive'],['training','training']];
 const nav=[['','terminal'],['holders','holders'],['launch','launchpad'],['ads','campaigns'],['how','how it works'],['docs','docs'],['self','self-portrait']];
 const sec=({pad:'launch',terms:'docs',privacy:'docs'})[view];
 const section=typeof sec==='string'?sec:(nav.find(x=>x[0]===view)?.[0]||'');
 const group=({launch:[['launch','+ launch a coin'],['pad','all coins'],['launch/drafts','my drafts']],ads:[['ads','+ run a campaign'],['ads/all','all campaigns'],['ads/drafts','my plans']],docs:[['docs','docs'],['terms','terms'],['privacy','privacy']],holders:[['holders','holders'],['holders/chart','growth'],['holders/lookup','wallet lookup']]})[section];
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
async function backup(){
 const source=async route=>{
  const r=await fetch('https://api.dexscreener.com/'+route,{signal:AbortSignal.timeout(9000),credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('Secondary market feed unavailable');
  return r.json()
 };
 const profiles=await source('token-profiles/latest/v1');
 const keys=[cfg.mint,...profiles.filter(x=>x.chainId==='solana').map(x=>x.tokenAddress)].filter(HZ.mint).slice(0,30);
 if(!keys.length)return;
 const pairs=await source('tokens/v1/solana/'+keys.join(','));
 const list=[];
 for(const r of pairs.sort((a,b)=>(+b.volume?.h24||0)-(+a.volume?.h24||0))){
  if(r.chainId!=='solana'||!HZ.mint(r.pairAddress)||!HZ.mint(r.baseToken?.address)||r.quoteToken?.address!=='So11111111111111111111111111111111111111112'||!r.txns?.m5||!(+r.priceUsd>0))continue;
  const symbol=String(r.baseToken.symbol||'').replace(/[^A-Za-z0-9._-]/g,'').slice(0,14);
  if(!symbol||/^sir$/i.test(symbol)||list.some(m=>m.symbol===symbol))continue;
  const image=String(r.info?.imageUrl||'');
  list.push({pool:r.pairAddress,mint:r.baseToken.address,symbol,price:+r.priceUsd,tx:r.txns,volume:+r.volume.h24,cap:+r.marketCap,fdv:+r.fdv,change:+r.priceChange?.h1||0,image:image.startsWith('https://cdn.dexscreener.com/')?encodeURI(image):'',rows:[],failed:true,checked:Date.now(),secondary:true});
  if(list.length===7)break
 }
 if(list.length){state.index=0;state.list=list;header();update()}
}
function poolSummary(m){
 if(!m?.tx)return banner();
 return table(['lookback','buys','sells','total'],Object.entries(m.tx).filter(([k])=>/^[hm][0-9]+$/.test(k)).map(([k,v])=>[k.slice(1)+k[0],num(v.buys),num(v.sells),num(v.buys+v.sells)]))+'<p class="d">Rolling pool totals · individual swaps '+(m.failed?'delayed, retrying.':'loading…')+'</p>'
}
function poolUrl(m){return m.secondary?'https://dexscreener.com/solana/'+m.pool:'https://www.geckoterminal.com/solana/pools/'+m.pool}
async function pull(){
 if(state.busy||document.hidden)return;
 state.busy=true;
 try{
  const now=Date.now();
  if(cfg.api)fetch(cfg.api+'/v1/dashboard',{signal:AbortSignal.timeout(8000),cache:'no-store'}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{if(d.project!=='HostZero'||d.mint!==(cfg.mint||null))throw Error();state.record=d;if(['holders','archive','pad'].includes(view)||view==='ads'&&part==='all'){if(!page.querySelector('input:focus,select:focus'))render()}else update()}).catch(()=>{state.record=null;update()});
  if(!state.list.length||now-state.updated>180000){
   const feed=await HZ.pub('dexes/pumpswap/pools?include=base_token,quote_token');
   const parsed=HZ.markets(feed),unique=new Map();
   if(HZ.mint(cfg.mint)){
    try{
     const official=HZ.markets(await HZ.pub('tokens/'+cfg.mint+'/pools?include=base_token,quote_token')).find(m=>m.mint===cfg.mint);
     if(official)parsed.unshift(official);
    }catch{state.error='Official pool unavailable.'}
   }
   for(const m of parsed)if(!unique.has(m.symbol.toUpperCase()))unique.set(m.symbol.toUpperCase(),m);
   const markets=Array.from(unique.values()).slice(0,7);
   if(!markets.length)throw Error('No pools available');
   const selected=focused()?.mint;
   state.list=markets.map(m=>{const previous=state.list.find(x=>x.pool===m.pool);return {...previous,...m,secondary:false,checked:previous?.secondary?0:previous?.checked,rows:previous?.rows||[]}});
   state.index=Math.max(0,state.list.findIndex(m=>m.mint===selected));
   state.updated=now;state.error=HZ.mint(cfg.mint)&&!state.list.some(m=>m.mint===cfg.mint)?'Official pool unavailable. Viewing public markets.':'';header();update();
  }
  const sorted=[focused(),...state.list.filter(x=>x!==focused()).sort((a,b)=>(a.checked||0)-(b.checked||0))];
  const targets=sorted.filter((m,i)=>!m.checked||now-m.checked>(m.failed?60000:i?96000:30000));
  const refresh=async m=>{
   try{
    const data=await HZ.pub('pools/'+m.pool+'/trades');
    m.rows=HZ.parse(data.data,m);m.failed=false
   }catch{m.failed=true}
   m.checked=Date.now()
  };
  if(targets.length){
   await Promise.all(targets.slice(0,2).map(refresh));
   if(!cfg.mint&&focused()?.failed&&!focused().rows.length&&state.list.some(m=>m.rows.length))state.index=state.list.findIndex(m=>m.rows.length);
   header();update();
   for(let i=2;i<targets.length;i+=2){
    await new Promise(resolve=>setTimeout(resolve,480));
    if(document.hidden)break;
    await Promise.all(targets.slice(i,i+2).map(refresh));header();update()
   }
  }
 }catch{
  if(!state.list.length)try{await backup()}catch{}
  state.error=focused()?.secondary?'DEX Screener · Solana pool totals · individual swaps delayed, retrying.':'Market feed unavailable. Retrying automatically.';update()
 }
 finally{state.busy=false}
}
function drawBars(el,m,small=false){
 let hover=-1;
 const paint=canvas(el,(c,w,h)=>{
  const rows=m?.rows||[],bins=HZ.candles(rows,small?5:state.period).slice(-Math.max(16,Math.floor((w-(small?20:70))/(small?6:8))));
  const pad=small?4:8,r=w-(small?4:Math.min(102,w*.25)),bottom=h-(small?4:22),top=small?7:28;
  const low=Math.min(...bins.map(b=>b.l)),high=Math.max(...bins.map(b=>b.h)),span=(high-low)||low*.001;
  const step=(r-pad)/Math.max(1,bins.length),x=i=>pad+(i+.5)*step,y=v=>top+(high-v+(high===low?span/2:0))*(bottom-top)*.63/span;
  if(!small)for(let i=0;i<=4;i++){const yy=top+(bottom-top)*.63*i/4;line(c,pad,yy,r,yy,'#202020');if(bins.length&&high>low)text(c,usd(high-span*i/4),r+6,yy)}
  if(!bins.length&&m?.tx?.m5){
   const series=['m5','m15','m30','h1','h6','h24'].filter(k=>m.tx[k]);
   const width=Math.max(10,w-138),step=Math.min(36,(h-18)/series.length);
   series.forEach((k,i)=>{
    const v=m.tx[k],yy=12+i*step,split=width*v.buys/Math.max(1,v.buys+v.sells);
    text(c,k.slice(1)+k[0],5,yy,gray);c.fillStyle='#ccc';c.fillRect(40,yy-3,split,6);c.fillStyle=red;c.fillRect(40+split,yy-3,width-split,6);
    text(c,compact(v.buys)+' / '+compact(v.sells),w-4,yy,white,'right')
   });
   text(c,'buys / sells · pool totals',6,h-8,gray);return
  }
  if(!bins.length){text(c,m?.failed?'Feed unavailable':m?.checked?'No swaps in this window':'Reading swaps…',pad+6,h/2);return}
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
 return `<p class="d note">${state.error||'PumpSwap · public markets via '+ext('https://www.geckoterminal.com/solana','GeckoTerminal')+' · latest swaps per pool · UTC'} ${!state.error&&state.list.some(x=>x.failed)?' · partial feed, retrying':''}</p>`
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
 return `<div class="chart"><div class="cap">${m?icon(m):''}<b>${m?.symbol||'Solana'}</b><b>${m?usd(m.rows[0]?.price||m.price):''}</b>
 <span class="tf">${m?.rows.length?periodButtons():'pool totals'}</span><span class="d e hide">● buys　<em>●</em> sells</span></div>
 <div class="cv"><canvas id="market" aria-label="Execution prices and traded SOL by interval"></canvas></div></div>
 <div class="feed"><div class="cap"><b>${m?.symbol||'Pool'} / SOL</b><span class="d">${m?.cap?'cap $'+compact(m.cap):m?.fdv?'FDV $'+compact(m.fdv):''}</span><span class="e">${m?ext(poolUrl(m),'pool')+' · ':''}${link('trades','worldwide trades')}</span></div>
 <div class="rows">${m?.rows?.length?ledgerRows(m.rows):poolSummary(m)}</div></div>`
}
function mount(m){
 const chart=$('#market');let end;
 function paint(){
  if(end)end();
  const at=stop.length;drawBars(chart,m);
  const callbacks=stop.splice(at);end=()=>callbacks.forEach(f=>f());
 }
 paint();stop.push(()=>end());
 $$('[data-tf]').forEach(b=>b.onclick=()=>{state.period=+b.dataset.tf;$$('[data-tf]').forEach(a=>a.classList.toggle('on',a===b));paint()})
}
function home(){
 const market=focused(),rows=all(),summary=HZ.rollup(rows),metrics=state.record?.metrics;
 page.innerHTML=`<div class="home terminal">
 <header><div><div class="big inf1"><em>One wallet.</em> How far can it spread?</div>
 <div class="inf2 d">public wallets: <b>${rows.length?num(summary.wallets.length):'—'}</b> · swaps: <b>${rows.length?num(rows.length):'—'}</b> · pools reporting: <b>${state.list.filter(m=>m.rows.length).length}/${state.list.length||'—'}</b></div>
 <p class="d">HostZero follows a token from its first wallet to the next. Who just received it, who bought more, and who brought someone else in? ${link('how','How it works')}</p></div>
 <div class="price"><span>confirmed hosts　${link('holders','details')}</span><b>${esc(metrics?.hosts??'—')}</b><span>creator rewards</span><b>${esc(metrics?.rewardsSol??'—')} SOL</b><span>distribution cost　${link('docs/money','rules')}</span><b>${esc(metrics?.costSol??'—')} SOL</b></div></header>
 ${charts(market)}
 <div class="key d"><b>Public market scan</b> · select a pool　<b>○</b> buys　<em>×</em> sells　<span class="y">▲</span> high volume　<span class="e">${link('pad','HostZero launches')} · ${link('web','wallet map')}</span></div>
 <div class="wins scan"><a class="win" href="#/HZ.0"><div class="h"><b>HZ.0</b> coordinator <em>network</em></div>
 <div class="brief">${rows.length?`<b>${num(summary.wallets.length)} wallets</b> traded across ${state.list.filter(m=>m.rows.length).length} pools. ${num(summary.wallets.filter(w=>w.markets.size>1).length)} appeared in more than one.<p>Buy volume　<b>${num(summary.buys)} SOL</b><br>Sell volume <em>${num(summary.sells)} SOL</em></p>`:state.error||'Reading public pool activity…'}</div>
 <div class="foot">wallet overlap <b>inspect</b></div></a>
 ${state.list.map((m,i)=>{
 const r=m.rows,stats=HZ.rollup(r),w=stats.wallets.length,last=r[0];
 const across=new Set(summary.wallets.filter(a=>a.markets.size>1).map(a=>a.wallet));
 const signals=['net '+sol(stats.buys-stats.sells)+' SOL',stats.wallets.filter(a=>a.buys>1).length+' repeat',w+' wallets',r.length?num(60000*r.length/Math.max(1000,last.time-r.at(-1).time))+'/min':'—',stats.wallets.filter(a=>across.has(a.wallet)).length+' shared',sol(stats.buys)+' SOL',sol(stats.sells)+' SOL'];
 return `<div class="win ${i===state.index?'focus':''}"><div class="h">${link('HZ.'+(i+1),'HZ.'+(i+1))} <span class="cut1">${channels[i+1]}</span><em>${w?signals[i]:m.secondary?'DEX Screener':'PumpSwap'}</em></div>
 <button class="poolpick" data-pool="${i}" aria-label="Chart ${m.symbol}" aria-pressed="${i===state.index}"><span class="str">${icon(m)}<b>${m.symbol}</b>　${m.failed?'pool totals':!m.checked?'reading…':num(r.length)+' swaps'} <span>${num(m.change)}% 1h</span></span>
 <canvas aria-label="${m.symbol} price and order flow"></canvas>
 <span class="str">${last?`<span class="y">${short(last.wallet)}</span> ${last.buy?'bought':'sold'} ${sol(last.sol)} SOL <span>${time(last.time)}</span>`:m.failed?'Trade feed delayed · retrying':'Waiting for swaps'}</span></button>
 <div class="foot">24h volume　<b>$${compact(m.volume)}</b> ${link('HZ.'+(i+1),'inspect')}</div></div>`
 }).join('')}</div></div>${banner()}`;
 mount(market);
 $$('[data-pool]').forEach(b=>{drawBars(b.querySelector('canvas'),state.list[b.dataset.pool],true);b.onclick=()=>{state.index=+b.dataset.pool;render();if(innerWidth<1100)$('#market').scrollIntoView({block:'center'})}})
}
const sol=x=>Number(x.toPrecision(4)).toString();
function trades(){
 const rows=all();
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(rows.length)} swaps</em> on Solana</div>${banner()}
 <div class="actions"><input id="query" type="search" placeholder="wallet, ticker, mint or signature" aria-label="search trades"><select id="side" aria-label="side"><option>all</option><option>buy</option><option>sell</option></select><button id="export">export JSON</button><span id="count"></span></div><div id="ledger"></div></div>`;
 const run=()=>{const q=$('#query').value.toLowerCase(),f=$('#side').value;const found=rows.filter(r=>(f==='all'||(r.buy?'buy':'sell')===f)&&[r.wallet,r.symbol,r.market,r.signature].some(v=>v.toLowerCase().includes(q)));$('#count').textContent=found.length+' matches';$('#ledger').innerHTML=ledgerRows(found,true);$('#export').onclick=()=>download('HostZero-swaps',found)};
 $('#query').value=filters.query;$('#side').value=filters.side;
 $('#query').oninput=e=>{filters.query=e.target.value;run()};$('#side').onchange=e=>{filters.side=e.target.value;run()};run()
}
const filters={query:'',side:'all'};
function agent(i){
 if(!i)return web();
 const m=state.list[i-1];if(!m){page.innerHTML='<p>Reading public pool activity…</p>'+banner();return}
 const rows=m.rows,{wallets,buys,sells}=HZ.rollup(rows);
 page.innerHTML=`<div class="home terminal"><header><div><div class="big">${icon(m)} <em>HZ.${i}</em> · ${m.symbol} / SOL</div>
 <p>${addr(m.mint)}　${ext(poolUrl(m),'pool details')} · ${link('training','compare markets')}</p>
 <p class="d">${num(wallets.length)} observed wallets · ${wallets.filter(w=>w.buys>1).length} repeat buyers · ${num(buys)} SOL bought · ${num(sells)} SOL sold</p></div>
 <div class="price"><span>24h volume</span><b>$${compact(m.volume)}</b><span>1h change</span><b>${num(m.change)}%</b></div></header>
 ${charts(m)}</div><h2>Wallet activity · latest pool sample</h2>
 ${table(['wallet','first seen UTC','last seen UTC','buys','sells','explore'],wallets.map(w=>[addr(w.wallet),time(w.first),time(w.last),w.buys,w.sells,link('web/'+w.wallet,'connections')]))}${banner()}`;
 mount(m)
}
function web(){
 const rows=all(),list=HZ.rollup(rows).wallets.sort((a,b)=>b.markets.size-a.markets.size||b.buys+b.sells-a.buys-a.sells);
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(list.length)} wallets</em> across ${state.list.length} public pools</div>
 <p>Each line connects a wallet to a market it traded. Shared markets alone do not prove a referral. ${link('archive','confirmed host paths')}</p>
 <div class="actions"><input id="lookup" type="search" aria-label="wallet search" placeholder="find a wallet"><button id="multi">multiple pools</button><button id="every">all wallets</button><span id="total"></span></div>
 <div class="hz-split"><div class="graph tall"><canvas id="web" aria-label="Wallet to pool map"></canvas></div><div id="list"></div></div>${banner()}</div>`;
 const q=$('#lookup');q.value=filters.web??(HZ.mint(part)?part:'');
 let subset=[],points=[];
 const el=$('#web'),paint=canvas(el,(c,w,h)=>{
  const positions=new Map(state.list.map((m,i)=>[m.mint,[w/2,(i+1)*h/(state.list.length+1)]]));
  const visible=subset.slice(0,200);
  points=visible.map((n,i)=>{
   const a=i*2.399963,r=.14+.34*Math.sqrt((i+1)/visible.length);
   const x=w*(.5+r*Math.cos(a)),y=h*(.5+r*Math.sin(a));
   n.markets.forEach(k=>line(c,x,y,...positions.get(k),n.markets.size>1?'#aa3228':'#333'));return {n,x,y}
  });
  for(const {n,x,y} of points){c.fillStyle=n.markets.size>1?'#ffce00':'#ccc';c.fillRect(x-2,y-2,4,4)}
  state.list.forEach(m=>{const [x,y]=positions.get(m.mint);c.fillStyle='#000';c.fillRect(x-50,y-9,100,18);text(c,m.symbol,x,y,red,'center')})
 });
 function run(){
  subset=list.filter(n=>(!filters.multi||n.markets.size>1)&&n.wallet.toLowerCase().includes(q.value.toLowerCase()));
  $('#total').textContent=subset.length+' matches · first 200 plotted';
  $('#list').innerHTML=table(['wallet','pools','buys','sells'],subset.map(n=>[addr(n.wallet),[...n.markets].map(k=>{let j=state.list.findIndex(m=>m.mint===k);return link('HZ.'+(j+1),state.list[j].symbol)}).join(' '),n.buys,n.sells]));paint()
 }
 el.onclick=e=>{const n=points.find(p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)<7);if(n){q.value=n.n.wallet;run()}};
 q.oninput=()=>{filters.web=q.value;run()};$('#multi').onclick=()=>{filters.multi=true;run()};$('#every').onclick=()=>{q.value=filters.web='';filters.multi=false;run()};run()
}
function training(){
 const report=state.list.map((m,i)=>{const {wallets,buys,sells}=HZ.rollup(m.rows),buyers=wallets.filter(w=>w.buys),repeat=buyers.filter(w=>w.buys>1);
 return [link('HZ.'+(i+1),icon(m)+m.symbol),num(buyers.length),repeat.length,buyers.length?num(repeat.length*100/buyers.length)+'%':'—',num(buys),num(sells),num(buys-sells)]});
 page.innerHTML=`<div class="arch"><div class="big">Which buyers <em>come back?</em></div>
 <p>Compare repeat purchases in the latest swaps from each pool. The sample covers different time spans. One wallet can place multiple orders in a single transaction.</p>
 ${table(['pool','buyers','repeat','share','buy SOL','sell SOL','net SOL'],report)}
 <div class="hz-split"><div><h2>How to read the results</h2><p>Repeat share counts wallets with two or more buy fills divided by wallets with at least one buy fill. An active wallet can be automated.</p><p>For HostZero campaigns, the meaningful test is whether a delivered token leads to a voluntary purchase. This table describes public activity only.</p>${link('docs/training','measurement rules')}</div>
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
 <p class="d">distribution priority</p><select name="priority"><option>shared markets</option><option>returning buyers</option><option>new buyers</option><option>accepted invitations</option></select>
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
 const holders=view==='holders',d=state.record||{},list=(holders?d.holders||[]:d.events||[]).filter(r=>HZ.mint(r.wallet)&&HZ.sig(r.signature));
 const title=holders?'holders':'confirmed events',snap=(d.history||[]).filter(x=>Number.isFinite(x.count)&&Number.isFinite(Date.parse(x.time)));
 page.innerHTML=`<div class="arch"><div class="hz-split"><div><div class="big"><em>${num(list.length)}</em> ${title}</div><p>${holders?'Balances and rewards · '+link('docs/holders','counting rules'):'Follow the origin of a distribution from its first confirmed transaction.'}</p></div>
 <div>${holders?`<div class="graph trend ${part==='chart'?'wide':''}"><canvas aria-label="Holder history"></canvas></div>${link(part==='chart'?'holders':'holders/chart',part==='chart'?'close chart':'expand chart')}`:link('web','open wallet map')}</div></div>
 <div class="actions"><input id="lookup" placeholder="find a wallet or transaction" type="search" aria-label="find a wallet"><select id="kind" aria-label="filter records"><option>all</option>${[...new Set(list.map(x=>x.kind))].map(x=>'<option>'+esc(x)+'</option>').join('')}</select><button id="export">export CSV</button></div>
 <div class="hz-split"><div id="ledger"></div><div class="detail"><h2>${holders?'Rewards for holders':'Host paths'}</h2>
 ${holders?table(['source','distributed','proof'],(d.rewards||[]).filter(r=>HZ.sig(r.signature)).map(r=>[esc(r.symbol),esc(r.amount),ext('https://solscan.io/tx/'+r.signature,'verify')])):table(['generation','confirmed'],[...new Set(list.map(r=>r.generation))].map(g=>[esc(g),list.filter(r=>r.generation===g).length]))}
 <p class="d">${holders?'A positive balance is a holding. Participation requires a separate action.':'A delivery records a transfer. An accepted referral links a host to a parent.'}</p>${link('docs/check','verification guide')}</div></div></div>`;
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
 <section><h2>The market in plain text</h2><p>One row per pool. Each block represents the SOL volume in a five-second interval, scaled to that pool’s peak.</p><pre id="ascii"></pre><button id="txt">download ASCII</button> · ${link('web','wallet map')}</section></div>`;
 const lines=state.list.map(m=>{const b=HZ.candles(m.rows,5).slice(-70),max=Math.max(...b.map(x=>x.b+x.s));return m.symbol.padEnd(16)+b.map(x=>'▁▂▃▄▅▆▇█'[Math.floor((x.b+x.s)/max*7)]).join('')});
 $('#ascii').textContent=lines.join('\n');$('#txt').disabled=!all().length;
 $('#txt').onclick=()=>{const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='HostZero.txt';a.click()}
}
function how(){
 page.innerHTML=`<div class="how"><div class="hero"><div><div class="big">What happens <em>after the airdrop?</em></div>
 <p class="lead">A token can reach thousands of addresses and stop there. HostZero follows the next move. Does the recipient buy more? Does another wallet join?</p>
 <p class="lead">Start with one wallet. Count each verified transfer, then follow the branches that keep growing.</p>
 <p>${link('web','explore public markets')} · ${link('docs','read the methodology')}</p></div>
 <div class="hzportrait"><img src="hostzero.png" alt="HostZero"></div></div>
 ${steps.map(([title,body,k,t,fields],i)=>`<section><div><h2><u>${i+1}</u><span>${title}</span></h2><p>${body}</p>${link(k,t)}</div><div class="hp"><p class="d">record / ${String(i+1).padStart(2,'0')}</p>${table([],fields.map(x=>x.split('|')))}</div></section>`).join('')}</div>`
}
function render(){
 reset();page.replaceChildren();[view='',part='',sub='']=location.hash.replace(/^#\/?/,'').split('/');
 header();
 const routes={'':home,holders:records,archive:records,trades,web,training,pad:()=>listings(true),self:portrait};
 if((view==='launch'||view==='ads')&&part==='drafts')drafts(view);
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
if(HZ.mint(cfg.mint)){
 const ca=$('#ca');ca.textContent='CA: '+short(cfg.mint)+' copy';ca.title=cfg.mint;ca.className='on';ca.tabIndex=0;ca.onclick=async()=>{try{await navigator.clipboard.writeText(cfg.mint);ca.textContent='CA: '+short(cfg.mint)+' copied'}catch{ca.textContent=cfg.mint}};ca.onkeydown=e=>{if(e.key==='Enter')ca.click()}
}
if(/^[A-Za-z0-9_]{1,15}$/.test(cfg.x))$('#social').innerHTML=ext('https://x.com/'+cfg.x,'X');
window.addEventListener('hashchange',()=>{scrollTo(0,0);filters.web=null;filters.multi=false;render()});
render();pull();setInterval(pull,17000);document.addEventListener('visibilitychange',pull);
})();

