(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const page=$('#page'),red='#ff4136',gray='#929292',white='#ececec';
const num=x=>Number(x).toLocaleString('en-US',{maximumFractionDigits:2});
const fmt=x=>x>0&&x<.01?'&lt;0.01':num(x);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const label=n=>'H'+String(n).padStart(3,'0');
const link=(k,t,c='')=>`<a class="${c}" href="#/${k}">${t}</a>`;
const opts=(a,x)=>a.map((v,i)=>`<option value="${i}" ${i===x?'selected':''}>${esc(v)}</option>`).join('');
const table=(head,rows)=>`<div class="scroll"><table><thead><tr>${head.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const book={fan:3,rate:55,rounds:8,seed:27,id:0};
let stop=[],view='',part='',sub='';
function reset(){for(const fn of stop)fn();stop=[];}
function read(key){
 try{
  const records=JSON.parse(localStorage.getItem('hostzero.v1.'+key)||'[]');
  if(!Array.isArray(records))return [];
  return records.filter(r=>{
   if(!r||typeof r!=='object')return false;
   if(key==='runs')return typeof r.at==='string'&&[r.seed,r.fan,r.rate,r.id,r.size].every(n=>Number.isSafeInteger(n)&&n>=0)&&r.id<1500&&r.size<=1500&&r.fan>=1&&r.fan<=5&&r.rate<=100;
   return typeof r.date==='string'&&typeof r.name==='string'&&Object.values(r).every(v=>typeof v==='string')&&(!r.image||/^data:image\/(png|jpeg|webp);base64,/.test(r.image));
  });
 }catch{return []}
}
function save(key,value){try{localStorage.setItem('hostzero.v1.'+key,JSON.stringify(value));return true}catch{return false}}
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const nav=[['','experiment'],['holders','holders'],['launch','launchpad'],['ads','campaigns'],['how','how it works'],['docs','docs'],['self','self-portrait']];
function drawNav(){
 const routeKey=['pad','terms','privacy'].includes(view)?view:'';
 const sec=({pad:'launch',terms:'docs',privacy:'docs'})[routeKey]??(nav.some(x=>x[0]===view)?view:'');
 const tabs=({launch:[['launch','+ launch a coin'],['pad','all coins'],['launch/drafts','my drafts']],ads:[['ads','+ plan a campaign'],['ads/all','all campaigns'],['ads/drafts','my plans']],docs:[['docs','docs'],['terms','terms'],['privacy','privacy']],holders:[['holders','holders'],['holders/chart','growth'],['holders/lookup','wallet lookup']]})[sec]||(sec?[]:[['','HostZero'],...HZ.strategies.map((_,i)=>['HZ.'+i,'HZ.'+i]),['trades','activity'],['web','infection tree'],['archive','archive'],['training','training']]);
 $('#secs').innerHTML=nav.map(([k,t])=>link(k,t,k===sec?'on':'')).join('');
 const key=view+((['ads','launch','holders'].includes(view)&&part)?'/'+(part==='edit'?'drafts':part):'');
 $('#tabs').hidden=!tabs.length;$('#tabs').innerHTML='<div>'+tabs.map(([k,t])=>link(k,t,k===key?'on':'')).join('')+'</div>';
 const active=$('#tabs .on');if(active)active.parentElement.scrollLeft=Math.max(0,active.offsetLeft-48);
 $$('#tabs .on,#secs .on').forEach(a=>a.setAttribute('aria-current','page'));
 document.title='HostZero'+(view?' · '+(tabs.concat(nav).find(x=>x[0]===key)?.[1]||'record unavailable'):'');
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
function plot(el,values,large=false){
 let selected=-1;
 const paint=canvas(el,(c,w,h)=>{
  const l=large?12:10,t=large?30:16,b=h-(large?32:16),end=w-(large?58:16);
  const max=Math.max(1,...values)*1.06;
  const xy=i=>[l+i*(end-l)/(values.length-1),b-(b-t)*values[i]/max];
  if(large)for(let j=0;j<5;j++){const y=t+(b-t)*j/4;line(c,l,y,end,y,'#222');text(c,num(max*(1-j/4)),end+7,y)}
  let [a,z]=xy(0);
  values.forEach((v,i)=>{
    const [x,y]=xy(i);
    line(c,a,z,x,z,white);line(c,x,z,x,y,white);
    c.fillStyle=i===selected?'#ffd400':red;c.fillRect(x-2,y-2,4,4);
    if(large&&(w>490||i%2===0))text(c,'G'+i,x,h-12,gray,'center');
    a=x;z=y;
  });
  if(selected>=0&&large){const [x,y]=xy(selected);line(c,x,t,x,b,gray);text(c,'generation '+selected+' · '+num(values[selected]),l,12,white)}
 });
 if(large){el.onpointermove=e=>{selected=Math.max(0,Math.min(values.length-1,Math.round((e.offsetX-12)/(el.clientWidth-70)*(values.length-1))));paint()};el.onpointerleave=()=>{selected=-1;paint()}}
}
function drawTree(el,nodes,pick){
 let points=[],hover=-1;
 const position=[];
 const groups=Array.from({length:book.rounds+1},()=>[]);
 nodes.forEach(n=>{position[n.id]=groups[n.g].length;groups[n.g].push(n.id)});
 let ending=matchMedia('(prefers-reduced-motion: reduce)').matches?book.rounds:0;
 const paint=canvas(el,(c,w,h)=>{
  const right=w-19,top=25,bottom=h-27,pad=18;
  points=nodes.map(n=>[pad+(right-pad)*n.g/book.rounds,top+(bottom-top)*(position[n.id]+.5)/groups[n.g].length]);
  const select=hover>=0?hover:(book.id<nodes.length?book.id:0);
  const trail=new Set(HZ.lineage(nodes,select));
  groups.forEach((g,i)=>{const x=pad+(right-pad)*i/book.rounds;
    line(c,x,20,x,h-24,'#1b1b1b');
    if(w>430||!(i%2)){text(c,'G'+i,x,10,gray,'center');text(c,i<=ending?g.length:'',x,h-11,g.length?white:gray,'center')}
  });
  for(const n of nodes){
   if(n.g>ending||!n.g)continue;
   const [x,y]=points[n.id],[a,b]=points[n.parent],mid=(x+a)/2;
   c.strokeStyle=trail.has(n.id)?'#ffd400':'#696969';c.beginPath();c.moveTo(a,b);c.bezierCurveTo(mid,b,mid,y,x,y);c.stroke()
  }
  nodes.forEach(n=>{
    if(n.g>ending)return;const [x,y]=points[n.id],r=n.id===0?5:n.id===select?4:groups[n.g].length>55?1.4:2.5;
    c.fillStyle=trail.has(n.id)&&n.id!==0?'#ffd400':n.id&&n.children.length?white:red;
    c.fillRect(x-r,y-r,2*r,2*r)
  });
  if(hover>=0){const [x,y]=points[hover];const px=Math.max(0,Math.min(w-108,x+6));c.fillStyle='#080808';c.fillRect(px,y-19,108,18);text(c,label(hover)+' · G'+nodes[hover].g,px+5,y-10,white)}
 });
 function nearest(e){let dist=14,id=-1;points.forEach(([x,y],i)=>{const d=Math.hypot(x-e.offsetX,y-e.offsetY);if(d<dist&&nodes[i].g<=ending){id=i;dist=d}});return id}
 el.onpointermove=e=>{hover=nearest(e);paint()};el.onpointerleave=()=>{hover=-1;paint()};
 el.onclick=e=>{const id=nearest(e);if(id>=0)pick(id)};
 const timer=setInterval(()=>{if(ending>=book.rounds)return clearInterval(timer);ending++;paint()},100);
 stop.push(()=>clearInterval(timer));
}
function controls(){
 return `<div class="tune"><label>contacts <select id="fan">${[1,2,3,4,5].map(x=>`<option ${book.fan===x?'selected':''}>${x}</option>`).join('')}</select></label><label>activation <input id="rate" type="range" min="0" max="100" step="1" value="${book.rate}"><output>${book.rate}%</output></label><button id="rerun">replay</button><button id="next">new seed</button></div>`;
}
function bindControls(refresh){
 $('#rate').oninput=e=>$('#rate+output').textContent=e.target.value+'%';
 $('#rate').onchange=$('#fan').onchange=()=>{book.fan=+$('#fan').value;book.rate=+$('#rate').value;book.id=0;refresh()};
 $('#rerun').onclick=refresh;$('#next').onclick=()=>{book.seed++;book.id=0;refresh()}
}

function agentCards(){
 return `<div class="wins">${HZ.strategies.map(([title,q,why,how,metric,f,r],i)=>`<a href="#/HZ.${i}" class="win"><div class="h"><b>HZ.${i}</b><span class="cut1">${title}</span><em>${i?'R '+num(f*r/100):'root'}</em></div><div class="cv">${i?`<canvas data-strategy="${i}" aria-label="Projected active hosts"></canvas>`:`<div class="orders0">${q}<br>${why}</div>`}</div><div class="v"><span class="y">${i?f+' × '+r+'%':'H000'}</span><span class="d cut1">${metric}</span></div><div class="nt"><div class="n cut1">${i?'generation 8 · '+fmt(HZ.series(f,r,8)[8].size)+' expected':'start with one host'}</div><span class="used">inspect</span></div></a>`).join('')}</div>`;
}
function home(){
 const nodes=HZ.tree(book.fan,book.rate,book.rounds,book.seed);
 const rows=HZ.series(book.fan,book.rate,book.rounds);
 page.innerHTML=`<div class="home">
 <header><div><div class="big inf1"><em>One wallet.</em> How far can it spread?</div>
 <div class="inf2 d">active hosts: <b>TBA</b> · creator rewards: <b>TBA</b> · ${link('how','how it works')}</div>
 <p class="d">HostZero starts with one wallet. Its AI will look for others with similar trading habits. Each new participant can start another branch. ${link('docs/infections','What counts as an infection?')}</p></div>
 <div class="price"><span>reproduction rate ${link('docs/r','details')}</span><b>R = ${num(book.fan*book.rate/100)}</b><span>local model · seed ${book.seed}</span><span>${nodes.length===1500?'cap reached':'G0–G8'}</span></div></header>
 <div class="chart"><div class="cap"><b>HostZero</b><span class="tf"><button class="on" id="branch">tree</button><button id="curve">growth</button></span><span class="d e">local experiment</span></div><div class="cv"><canvas id="network" aria-label="Local branching experiment"></canvas></div>${controls()}</div>
 <div class="feed"><div class="cap"><span class="d">one seed · eight generations</span><span class="e">${link('web','trace a host')}</span></div>
 <div class="rows">${table(['round','parents','new hosts','total','observed R'],rows.map(({g})=>{
 const now=nodes.filter(n=>n.g===g).length,prev=nodes.filter(n=>n.g===g-1).length;
 return [now?link('web/g/'+g,'G'+g):'G'+g,g?prev:'root',`<em>${now}</em>`,nodes.filter(n=>n.g<=g).length,prev?num(now/prev):'—']}))}</div>
 <div class="d" id="readout"></div></div>
 <div class="key d"><b>agent strategies</b> · compare example settings, not live results    <span class="y">■</span> selected path   <em>■</em> endpoint   <b>■</b> parent</div>
 ${agentCards()}</div>`;
 bindControls(render);
 let clean;
 const draw=(growth)=>{
  if(clean)clean();
  const next=document.createElement('canvas');next.id='network';next.setAttribute('aria-label',growth?'Expected hosts per generation':'Branching model');$('#network').replaceWith(next);
  const at=stop.length;$('#branch').classList.toggle('on',!growth);$('#curve').classList.toggle('on',growth);
  if(growth){plot(next,rows.map(r=>r.size),true);$('#readout').textContent='Expected active hosts per generation. Hover over the plot to inspect a round.'}
  else{drawTree(next,nodes,id=>{book.id=id;location.hash='/web/'+id});$('#readout').textContent='Select a square to trace its path. Local model only · no transfers.'}
  const ends=stop.splice(at);clean=()=>ends.forEach(f=>f());
 };
 stop.push(()=>clean?.());
 $('#branch').onclick=()=>draw(false);$('#curve').onclick=()=>draw(true);draw(false);
 $$('[data-strategy]').forEach(el=>{const [,,,,,f,r]=HZ.strategies[+el.dataset.strategy];plot(el,HZ.series(f,r,8).map(x=>x.size))});
}
function treePage(){
 const nodes=HZ.tree(book.fan,book.rate,8,book.seed);
 if(part==='g')book.id=nodes.find(n=>n.g===+sub)?.id||0;
 else if(part!==''&&nodes[Number(part)])book.id=Number(part);
 const n=nodes[book.id]||nodes[0];book.id=n.id;
 const path=HZ.lineage(nodes,n.id),to=id=>link('web/'+id,label(id));
 page.innerHTML=`<div class="arch"><div class="big"><em>${num(nodes.length)} hosts</em> from one seed</div><p class="d">Local infection tree · seed ${book.seed} · ${nodes.length===1500?'display limit reached at 1,500 hosts':'eight rounds'} · select a node to inspect its lineage.</p>
 <div class="hz-split"><div><div class="graph tall"><canvas id="network" aria-label="Propagation tree"></canvas></div>${controls()}</div>
 <div class="detail"><div class="cap">trace a host <span class="e y">${label(n.id)}</span></div>
 <label>local host <select id="trace">${opts(nodes.map(x=>label(x.id)+' · generation '+x.g),n.id)}</select></label>
 <p class="d">path from patient zero</p><p>${path.map(to).join(' / ')}</p>
 <p>generation <em>${n.g}</em> · direct children <b>${n.children.length}</b></p>
 <p>${n.children.map(to).join(' · ')||'No children in this run.'}</p>
 <p class="d">IDs belong to this run only. Similar trading activity cannot prove that one wallet invited another.</p>
 <div class="actions"><button id="store">save run</button><button id="export">export JSON</button>${link('archive','archive')}</div><p id="msg" role="status"></p></div></div>
 <p>${Array.from({length:9},(_,g)=>(count=>count?link('web/g/'+g,'G'+g+' ('+count+')'):'<span class="d">G'+g+' (0)</span>')(nodes.filter(n=>n.g===g).length)).join(' · ')}</p></div>`;
 drawTree($('#network'),nodes,id=>location.hash='/web/'+id);
 $('#trace').onchange=e=>location.hash='/web/'+e.target.value;
 bindControls(()=>{history.replaceState(null,'','#/web');render()});
 $('#export').onclick=()=>download('HostZero-seed-'+book.seed,{type:'local-model',settings:book,nodes});
 $('#store').onclick=()=>{const recent=read('runs');recent.unshift({...book,at:new Date().toISOString(),size:nodes.length});$('#msg').textContent=save('runs',recent.slice(0,50))?'Saved in this browser.':'Browser storage is unavailable.'};
}
function agent(i){
 const [title,q,why,how,metric,fan,rate]=HZ.strategies[i];
 const rows=HZ.series(fan,rate,8);
 page.innerHTML=`<div class="agent"><header><div class="big"><em>HZ.${i}</em> · ${title}</div><p>${q}</p></header>
 <div class="steps"><h2>01  What to look for</h2><p>${why}</p><h2>02  How to measure it</h2><p>${how}</p>
 <h2>03  Try this profile</h2><p class="d">This profile uses illustrative settings. The curve shows expected active hosts before any cap.</p>
 <div class="graph"><canvas aria-label="Expected growth"></canvas></div><button id="apply">run this profile</button> · ${link('training','compare profiles')}</div>
 <div class="hist"><p class="y">${metric}</p><p>${fan} contacts × ${rate}% activation · R = ${num(fan*rate/100)}</p>
 ${table(['generation','expected hosts','cumulative'],rows.map(x=>['G'+x.g,fmt(x.size),fmt(x.total)]))}<p>${link('HZ.'+((i+1)%8),'next strategy')} · ${link('docs/agents','agent design')}</p></div></div>`;
 plot($('canvas'),rows.map(x=>x.size),true);
 $('#apply').onclick=()=>{Object.assign(book,{fan,rate,id:0});location.hash='/web'};
}
function training(){
 const list=HZ.strategies.map(x=>x[0]);
 page.innerHTML=`<div class="train"><header><div class="big">What makes a branch <em>keep growing?</em></div><p>Compare two sets of assumptions, then score an observation. All calculations stay in your browser.</p></header>
 <div class="what"><div class="actions"><select aria-label="profile A" id="a">${opts(list,1)}</select> vs <select aria-label="profile B" id="b">${opts(list,6)}</select></div><div id="compare"></div></div>
 <div class="side"><h2>Measure a completed round</h2><p class="d">Use the same observation window for every parent. Only count distinct, confirmed participants.</p>
 <label>active parents<input id="parents" type="number" min="1" step="1" value="10"></label><label>new participants<input id="children" type="number" min="0" step="1" value="12"></label>
 <p class="big" id="result"></p><p>In a future live run, the agents would use participation after a distribution to test their selection rules. An incoming transfer alone would carry no weight.</p>${link('docs/training','how to compare strategies')}</div></div>`;
 const update=()=>{
 const chosen=[$('#a'),$('#b')].map(e=>HZ.strategies[+e.value]),[a,b]=chosen.map(s=>HZ.series(s[5],s[6],8));
 $('#compare').innerHTML=`<p class="d">${chosen.map((s,i)=>'AB'[i]+' · '+s[5]+' contacts × '+s[6]+'% activation').join(' / ')}</p>`+table(['round','expected A','expected B','A − B'],a.map((x,i)=>['G'+i,fmt(x.size),fmt(b[i].size),num(x.size-b[i].size)]));
 };
 const score=()=>{const p=+$('#parents').value,c=+$('#children').value;$('#result').textContent=p>0&&Number.isInteger(p)&&Number.isInteger(c)&&c>=0&&$('#children').value!==''?'R = '+num(c/p)+' · '+(c>p?'growing':c===p?'steady':'declining'):'Check the counts.'};
 $('#a').onchange=$('#b').onchange=update;$('#parents').oninput=$('#children').oninput=score;score();update()
}

function drafts(type){
 const plans=read(type),coin=type==='launch';
 page.innerHTML=`<div class="arch"><div class="big">Your ${coin?'coin drafts':'campaign plans'}</div><p>Only saved in this browser. ${link(type,coin?'prepare another coin':'plan a campaign')}</p><div id="items"></div></div>`;
 $('#items').innerHTML=plans.length?table(['saved','name','audience','actions'],plans.map((r,i)=>[esc(r.date.slice(0,10)),esc(r.name),esc(r.audience),`<button data-edit="${i}">edit</button> <button data-dl="${i}">export</button> <button data-del="${i}">delete</button>`])):'<p class="d">No saved drafts yet.</p>';
 $$('[data-edit]').forEach(el=>el.onclick=()=>location.hash='/'+type+'/edit/'+el.dataset.edit);
 $$('[data-dl]').forEach(el=>el.onclick=()=>download('HostZero-'+type,plans[el.dataset.dl]));
 $$('[data-del]').forEach(el=>el.onclick=()=>{if(confirm('Delete this draft from this browser?')){plans.splice(+el.dataset.del,1);save(type,plans);render()}});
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
   if(!row.name.trim()){msg.textContent='Enter a name or address.';return}
   if(ev.submitter?.value==='export'){download('HostZero-'+key,row);msg.textContent='Draft exported.';return}
   if(existing)plans[i]=row;else plans.unshift(row);
   if(!save(key,plans))throw Error();
   location.hash='/'+key+'/drafts'
  }catch{msg.textContent='Cannot save here. Try exporting the draft instead.'}
 }
}
const actions=`<div class="actions"><button class="act" type="submit">save draft</button><button type="submit" value="export">export JSON</button></div><span id="status" role="status"></span>`;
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
 <p>Pre-launch · draft only. No wallet connection, token creation or transfer.</p>${actions}
 <p class="d agree">Read the ${link('terms/launch','launch terms')} and ${link('privacy/browser','storage policy')}.</p></div></form></section>
 <section class="lbox"><div class="lh2"><b>2</b><span>already have a token?</span></div><div class="way2"><p>Start with an existing Solana mint and a description of the people you want to reach.</p>
 <ol><li>Set a budget and estimate the cost per contact.</li><li>Choose how to track participation across generations.</li><li>Keep the plan on this device until the service opens.</li></ol>
 <p>${link('ads','create a campaign plan')}</p><hr><p class="d">How a distribution would work</p>
 <p>Creator rewards could fund the next round. The project would pay the costs. Hosts would not grant access to their wallets.</p>
 <p>${link('docs/money','funding rules')} · ${link('pad','all coins')}</p></div></section></div></div>`;
 let url;stop.push(()=>{if(url)URL.revokeObjectURL(url)});
 wireForm('launch',v=>{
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
 page.innerHTML=`<div class="ads1"><div class="big">Plan a campaign for an existing <em>Solana token</em></div>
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
 <p>Reserve for operating costs and future rounds. The final fee schedule has not been set.</p>
 <p class="d">No funds will be sent. Assumptions and drafts stay on this device.</p>${actions}<p>${link('terms/campaigns','campaign terms')}</p></section>
 </form></div>`;
 wireForm('ads',v=>{
 const r=HZ.budget(+v.sol,+v.unit,+v.share);
 $('#total').textContent=num(v.sol)+' SOL';$('#direct').textContent=r?num(r.count)+' contacts':'—';
 $('#reach').textContent=r&&+v.rate<=100&&+v.rate>=0?num(Math.floor(r.count*v.rate/100))+' hosts':'—';
 $('#other').textContent=r?num(r.other)+' SOL':'—'
 })
}
function listings(coin){
 const name=coin?'coins':'campaigns',key=coin?'launch':'ads';
 page.innerHTML=`<div class="ads0"><div class="big">All ${name} · <em>0 published</em></div>
 <p>Only launches and campaigns verified through HostZero will appear here. Drafts stay private.</p>
 <div class="wins pads trio">${[[coin?'new coin':'new campaign',key,coin?'Choose your audience, pair and artwork.':'Plan the budget for an existing token.'],['my drafts',key+'/drafts',read(key).length+' saved on this device.'],['attribution','docs/check','How to distinguish a delivery from an active host.']].map(([t,k,d],i)=>`<a href="#/${k}" class="win"><div class="h"><em>0${i+1}</em><b>${t}</b></div><div class="orders0">${d}</div><div class="n">open</div></a>`).join('')}</div>
 ${table([coin?'coin':'campaign','mint','first host','active hosts','generation','status'],[])}
 <p class="d">No public ${name} yet.</p></div>`
}
function ledger(){
 const holders=view==='holders',archive=view==='archive',runs=read('runs');
 const headings=holders?['wallet','balance','first received','last activity']:['time','token','event','host','generation','transaction'];
 const title=holders?'HostZero holders':archive?'Archive':'Network activity';
 page.innerHTML=`<div class="arch"><div class="big">${title} · <em>pre-launch</em></div>
 <p>${holders?'A holder is a wallet with a positive token balance. Active hosts are counted separately.':'Public entries will require a confirmed mint and a verifiable transaction.'}</p>
 ${holders&&part==='chart'?'<div class="emptyPlot">Holder history starts at the first confirmed supply snapshot.</div>':`<div class="query0"><label>${holders?'wallet lookup':'transaction or wallet'}<input type="search" id="lookup" placeholder="paste a public address" maxlength="96"></label><span id="found" class="d" role="status"></span></div>${table(headings,[])}<p class="d">No public records yet. CA: TBA</p>`}
 ${archive?`<hr><div class="big">Saved experiments</div><p>Private to this browser · last 50 runs. ${link('web','open infection tree')}</p>
 ${runs.length?table(['saved','seed','contacts','activation','nodes',''],runs.map((r,i)=>[esc(r.at.slice(0,19)),r.seed,r.fan,r.rate+'%',r.size,`<button data-load="${i}">replay</button> <button data-remove="${i}">delete</button>`])):'<p class="d">Use “save run” in the infection tree to keep an experiment here.</p>'}`:
 `<hr><div class="big">${holders?'Holding vs. participating':'How to read the ledger'}</div><p>${holders?'Receiving a distribution can change a balance. Only a voluntary action can start a new branch.':'A delivery needs a transaction signature. An invitation needs an acceptance. A model suggestion has neither and stays out of this ledger.'}</p>
 <p>${link('docs/check','verification guide')} · ${link('web','trace a local branch')} · ${link('archive','saved experiments')}</p>`}</div>`;
 if($('#lookup'))$('#lookup').oninput=e=>$('#found').textContent=e.target.value?'No indexed records. The token has not launched.':'';
 if(holders&&part==='lookup')$('#lookup').focus();
 $$('[data-load]').forEach(btn=>btn.onclick=()=>{const {seed,id,fan,rate}=runs[btn.dataset.load];Object.assign(book,{seed,id,fan,rate});location.hash='/web'});
 $$('[data-remove]').forEach(btn=>btn.onclick=()=>{runs.splice(+btn.dataset.remove,1);save('runs',runs);render()});
}


function docs(){
 const entries=guide[view];page.innerHTML=`<div class="docs"><nav>${entries.map(([k,t])=>link(view+'/'+k,t,k===part?'r':'')).join('')}</nav><div>${entries.map(([k,t,...body])=>`<section id="entry-${k}"><h2>${t}</h2>${body.map(p=>`<p>${p}</p>`).join('')}</section>`).join('')}</div></div>`;
 const focus=entries.find(x=>x[0]===part);if(focus)requestAnimationFrame(()=>document.getElementById('entry-'+focus[0])?.scrollIntoView());
}
function how(){
 const examples=[
 ['generation | parent | new host','G0 | — | H000','G1 | H000 | H001','G2 | H001 | H002'],
 ['audience | signal','early users | discovery time','returning users | active days','new groups | low overlap'],
 ['profile | question','HZ.1 | which interests overlap?','HZ.4 | who comes back?','HZ.5 | who is outside this group?'],
 ['same mints | 3','distinct mints | 12','overlap | 25%'],
 ['distribution | tokens and delivery','operations | inference and infrastructure','reserve | future rounds'],
 ['event | delivery | activation','transfer | yes | no','invitation | no | no','acceptance | no | yes'],
 ['evidence | attribution','shared interests | hypothesis','accepted invitation | direct parent'],
 ['model | expected hosts','G0 | 1','G1 | 2','G2 | 4','G3 | 8'],
 ['ratio | interpretation','R < 1 | shrinking','R = 1 | steady','R > 1 | growing'],
 ['contacts | activation | expected R','3 | 20% | 0.60','3 | 50% | 1.50','3 | 80% | 2.40'],
 ['test | control','same observation window | required','same contact budget | required','measure | later actions'],
 ['budget | 1 SOL','distribution share | 80%','assumed unit cost | 0.001 SOL','capacity | 800 contacts'],
 ['record | evidence','public transfer | finalized signature','local branch | parent ID + seed'],
 ['G0 | G1 | G2 | G3 | G4','1 | 2 | 1 | 0 | 0']
 ];
 page.innerHTML=`<div class="how"><div class="hero"><div><div class="big">Can one wallet start <span class="r">a chain reaction?</span></div>
 <p class="lead">Sending out a token is easy. The question is what happens after someone gets it.</p><p class="lead">HostZero is a Solana experiment in how participation spreads from wallet to wallet.</p>
 <div class="crew"><b>HZ.0</b><div>Patient zero. The first point in the tree.</div><b>HZ.1 …</b><div>Strategies for finding and comparing new branches.</div></div><p class="lead">Try the ${link('web','local model')} or read the ${link('docs','research notes')}.</p></div>
 <div><div class="cap">one root · eight generations <span class="e d">local model</span></div><div class="graph tall"><canvas aria-label="Local branching model"></canvas></div></div></div>
 ${steps.map(([title,p,k,t],i)=>`<section><div><h2><u>${i+1}</u><span>${title}</span></h2><p>${p}</p>${link(k,t)}</div><div class="hp"><p class="d">example · ${String(i+1).padStart(2,'0')}</p>${table([],examples[i].map(x=>x.split(' | ').map(esc)))}</div></section>`).join('')}</div>`;
 drawTree($('canvas'),HZ.tree(3,55,8),id=>{Object.assign(book,{fan:3,rate:55,seed:27,id});location.hash='/web/'+id});
}
function portrait(){
 page.innerHTML=`<div class="self"><div class="ptop"><div class="hzportrait"><img src="hostzero.png" alt="HostZero · white ASCII zero with a red slash and eight spokes"></div>
 <div><div class="big">HostZero · self-portrait</div><p>One zero, eight spokes. Each endpoint is another place a branch could begin.</p>
 <p>The slash marks the seed. The white characters form the network around it. Switch the seed or change the contact rate below to draw a different family tree.</p>
 <a href="hostzero.png" download="HostZero.png">download the original logo</a></div></div>
 <section><h2>One seed in plain text</h2><pre id="ascii"></pre>${controls()}<p><button id="txt">download ASCII</button> · ${link('web','trace this run')}</p></section></div>`;
 const nodes=HZ.tree(book.fan,book.rate,8,book.seed);
 const lines=Array.from({length:9},(_,g)=>{const n=nodes.filter(x=>x.g===g).length;return 'G'+g+'  '+String(n).padStart(4)+'  '+('+#@%'.charAt(g%4)).repeat(Math.min(70,n))+(n>70?'…':'')});
 $('#ascii').textContent=lines.join('\n');
 $('#txt').onclick=()=>{const a=document.createElement('a');a.href='data:text/plain;charset=utf-8,'+encodeURIComponent(lines.join('\n'));a.download='HostZero-'+book.seed+'.txt';a.click()};
 bindControls(render)
}
function render(){
 reset();[view='',part='',sub='']=location.hash.replace(/^#\/?/,'').split('/');
 drawNav();
 const routes={'':home,holders:ledger,archive:ledger,trades:ledger,web:treePage,training,launch,ads:campaign,pad:()=>listings(true),how,docs,terms:docs,privacy:docs,self:portrait};
 if((view==='launch'||view==='ads')&&part==='drafts')drafts(view);
 else if(view==='ads'&&part==='all')listings(false);
 else if(/^HZ\.[0-7]$/.test(view))agent(+view.slice(-1));
 else if(Object.hasOwn(routes,view))routes[view]();
 else page.innerHTML=`<p class="big">No HostZero record at this address.</p><p>${link('','return to the experiment')} · ${link('pad','all coins')}</p>`;
}
window.addEventListener('hashchange',()=>{scrollTo(0,0);render()});
render();

})();
