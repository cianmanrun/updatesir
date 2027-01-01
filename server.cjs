// SIR local frontend, public GET requests only. No cookies or client authentication forwarded.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const local=process.argv.includes('--offline');
const port=Number(process.env.SIR_PORT)||(local?45329:45328);
const dir=path.join(__dirname,'site'),snap=path.join(__dirname,'snapshot');
const mk=k=>path.join(snap,crypto.createHash('sha256').update(k).digest('hex'));
function memo(u){
 let p=mk(u);
 if(!fs.existsSync(p+'.json'))return;
 return [p,JSON.parse(fs.readFileSync(p+'.json','utf8'))];
}
function stream(file,type,res,head=false){
 res.writeHead(200,{'Content-Type':type,'Content-Length':fs.statSync(file).size});
 if(head)return res.end();
 fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
}
function note(res,status,msg){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify({no:msg,error:msg}));}
const server=http.createServer(async (req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
 if(req.headers.host!=='127.0.0.1:'+port && req.headers.host!=='localhost:'+port)return note(res,403,'Local only');
 if(!['GET','HEAD'].includes(req.method))return note(res,405,'Read-only local copy. Submissions require the original site.');
 try{
 const u=new URL(req.url,'http://127.0.0.1'),name=u.pathname;
 if(name==='/_sir_status')return res.end(JSON.stringify({project:'SIR',offline:local}));
 const savedFile=/^\/snapshot\/([a-f0-9]{64})$/.exec(name);
 if(savedFile){
   const file=path.join(snap,savedFile[1]);
   if(!fs.existsSync(file+'.json'))return note(res,404,'Not found');
   return stream(file,JSON.parse(fs.readFileSync(file+'.json','utf8')).mime,res);
 }
 if(!name.startsWith('/api/')){
  const n=name==='/'?'index.html':name.slice(1);
  if(!/^(?:pic\/)?[\w.-]+\.(?:html|js|css|png)$/i.test(n))return note(res,404,'Not found');
  const f=path.join(dir,n);
  if(!fs.existsSync(f))return note(res,404,'Not found');
  if(n==='index.html'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
   const html=fs.readFileSync(local?path.join(dir,'preview.html'):f,'utf8').replace('src="live.js"','src="local-live.js"');
   return res.end(local ? html : html.replace('<body>', '<body><script src="local-status.js"></script>'));
  }
   return stream(f,({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'})[path.extname(f)],res,req.method==='HEAD');
 }
 const key=name+u.search;
 if(!/^\/api\/[a-zA-Z0-9_./%-]+$/.test(name) || key.length>2500 || /%2e|%2f|%5c/i.test(name))return note(res,400,'Bad path');
 const ev=name.endsWith('/live');
 if (local) return note(res,404,'See the local archive.');
 if(name.includes('/pic/') || name.startsWith('/api/pic?')){
   const cache=memo(key);
   if(cache)return stream(cache[0],cache[1].mime,res);
 }
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),ev?40000:19000);
 res.on('close',()=>{clearTimeout(timer);ctl.abort()});
 try{
 const r=await fetch('https://sir.computer'+key,{redirect:'error',signal:ctl.signal,headers:{Accept:ev?'text/event-stream':'*/*'}});
 const mime=r.headers.get('content-type')||'application/octet-stream';
 if(ev&&r.ok){
   res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});res.flushHeaders();
   for await(const x of r.body){timer.refresh();if(!res.write(x))await new Promise(ok=>{res.once('drain',ok);res.once('close',ok)})}
   return res.end()
 }
 const bytes=Buffer.from(await r.arrayBuffer());
 res.writeHead(r.status,{'Content-Type':mime});res.end(bytes);
 }finally{clearTimeout(timer)}
 }catch(e){if(!res.headersSent&&!res.destroyed)note(res,502,'Public source unreachable. Use Offline.cmd for the archive.');else res.destroy()}
});
server.on('error',e=>{console.error(e.message);process.exit(1)});
server.listen(port,'127.0.0.1',()=>console.log('SIR http://127.0.0.1:'+port+'/#/'));
