'use strict';
// Read-only public projection. Incoming notifications invalidate the REST response.
function followHostZero(settings,apply,receive,channel='official',receipts=()=>{}){
 const {endpoint,reader}=settings;
 if(!endpoint||!reader)return;
 const config='hostzero_public_v1',ledger='hostzero_data_v1';
 let active=true,socket=null,ready=false,seq=0,joined,beat,check,retry,slow=1200,last=0,lastData=0;
 let configPending=false,again=false,dataId=0;
 const read=async table=>{
  const r=await fetch(endpoint+'/rest/v1/'+table+'?channel=eq.'+channel+'&select=*',{headers:{apikey:reader},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5500)});
  if(!r.ok)throw Error('HostZero HTTP '+r.status);
  return (await r.json())[0]||null
 };
 async function history(){
  const id=++dataId;lastData=Date.now();
  try{const row=await read(ledger);if(id===dataId&&active)receive(row?.payload||null)}catch{}
 }
 async function refresh(){
  if(document.hidden||!active)return;
  if(configPending){again=true;return}
  configPending=true;clearTimeout(check);
  try{
   const row=await read(config);
   if(!active)return;
   if(row?.channel===channel&&Number.isSafeInteger(row.revision)&&row.revision>last){
    if(row.mint!==null&&!HZ.mint(row.mint))throw Error('Invalid mint');
    apply(row);last=row.revision;history()
   }
   if(Date.now()-lastData>(ready?45000:10000))history();
   slow=1200;
  }catch{slow=Math.min(15000,slow*2)}
  finally{
   configPending=false;
   if(active)check=setTimeout(refresh,again?0:ready?30000:slow);
   again=false
  }
 }
 function connect(){
  if(!active||document.hidden||socket)return;
  const topic='realtime:hostzero-'+channel;
  const ws=socket=new WebSocket(endpoint.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(reader)+'&vsn=1.0.0');
  const send=(event,payload,t=topic)=>{const ref=String(++seq);ws.send(JSON.stringify({topic:t,event,payload,ref}));return ref};
  ws.onopen=()=>{
   joined=send('phx_join',{config:{broadcast:{self:false},presence:{key:''},postgres_changes:[config,ledger].map(table=>({event:'*',schema:'public',table,filter:'channel=eq.'+channel})).concat([{event:'INSERT',schema:'public',table:'hz_receipts'}])}});
   beat=setInterval(()=>{if(ws.readyState===1)send('heartbeat',{},'phoenix')},24000)
  };
  ws.onmessage=({data})=>{
   if(socket!==ws)return;
   const msg=JSON.parse(data);
   if(msg.event==='phx_reply'&&msg.ref===joined&&msg.payload.status==='ok'){ready=true;refresh()}
   if(msg.event==='system'&&msg.payload.status==='error'){ready=false;refresh()}
   if(msg.event==='phx_error'||msg.event==='phx_close')ws.close();
   if(msg.event==='postgres_changes'){
    if(msg.payload.data.table===config)refresh();else if(msg.payload.data.table===ledger)history();else receipts()
   }
  };
  ws.onclose=()=>{if(socket!==ws)return;clearInterval(beat);socket=null;ready=false;refresh();if(active&&!document.hidden)retry=setTimeout(connect,8000)}
 }
 function wake(){
  if(document.hidden){lastData=0;clearTimeout(check);clearTimeout(retry);socket?.close();return}
  refresh();connect()
 }
 document.addEventListener('visibilitychange',wake);
 window.addEventListener('online',wake);window.addEventListener('pageshow',wake);
 wake();
 return ()=>{active=false;socket?.close();clearTimeout(check);clearTimeout(retry);clearInterval(beat);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);window.removeEventListener('pageshow',wake)}
}
