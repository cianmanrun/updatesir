import {sample} from './chain.mjs'
import {discover,observe,assign} from './core.mjs'
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, rest=Deno.env.get('SUPABASE_URL')+'/rest/v1/'
const base='https://api.geckoterminal.com/api/v2/networks/solana/'
async function db(path:string,method='GET',body?:unknown) {
 const r=await fetch(rest+path,{method,body:JSON.stringify(body),headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:method==='POST'?'resolution=merge-duplicates,return=minimal':'return=representation'},signal:AbortSignal.timeout(4400)})
 if(!r.ok)throw Error('store '+r.status)
 if(method==='POST')return
 return r.json()
}
Deno.serve(async req=>{
 const reply=(v:unknown,s=200)=>Response.json(v,{status:s})
 if(req.method!=='POST'||Number(req.headers.get('Content-Length'))>200)return reply({},405)
 const ticket=(await req.json().catch(()=>null))?.ticket
 if(typeof ticket!=='string'||!(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(ticket)))return reply({},403)
 try{
  const [state]=await db('hz_watch_state?id=eq.1&expires=gt.now&token=eq.'+ticket,'PATCH',{token:null})
  if(!state)return reply({},403)
  const [current,config]=await Promise.all([db('hz_observations?select=channel,summary,journal'),db('hostzero_public_v1?channel=eq.official&select=mint,preview_mint')])
  const prev=new Map<number,any>(current.map((r:any)=>[r.channel,r]))
  const now=Date.now(), sources=state.sources, errors:string[]=[]
  const paused=Date.parse(state.pause_until)>now
  let limited=false
  async function market(path:string){
   const r=await fetch(base+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(5300)})
   if(r.status===429)limited=true
   if(!r.ok)throw Error('feed '+r.status)
   return r.json()
  }
  const official=config[0]?.mint||config[0]?.preview_mint
  let chart:any=null
  if(!paused&&official&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(official)&&state.seq%4===0){
   try{
    const sol='So11111111111111111111111111111111111111112'
    const pools=await (await fetch('https://api.dexscreener.com/token-pairs/v1/solana/'+official,{signal:AbortSignal.timeout(2600)})).json()
    const best=pools.filter((r:any)=>r?.chainId==='solana'&&['pumpswap','pumpfun'].includes(r.dexId)&&r.baseToken?.address===official&&r.quoteToken?.address===sol&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(r.pairAddress))
     .sort((a:any,b:any)=>(+b.liquidity?.usd||0)-(+a.liquidity?.usd||0))[0]
    if(best)chart={pool:best.pairAddress,mint:official}
   }catch{errors.push('pair discovery')}
  }
  const paths=['dexes/pumpswap/pools','trending_pools','new_pools']
  const slot=(state.seq-1)%3
  if(!paused&&!chart&&(!sources[slot]||now-sources[slot].at>=300000)){
   try{
    const rows=discover(await market(paths[slot]+'?include=base_token,quote_token,dex'))
    if(rows.length)sources[slot]={at:now,rows}
   }catch(e){errors.push(String(e).slice(0,60))}
  }
  const blocked=new Set([...current.map((r:any)=>r.summary.mint),official,config[0]?.preview_mint])
  const candidates:any[]=[]
  for(const s of Object.values(sources) as any[])if(now-s.at<1800000){
   for(const m of s.rows){
    if(!blocked.has(m.mint)&&m.decimals===6&&m.dex==='pumpswap'){
     candidates.push(m);blocked.add(m.mint)
    }
   }
  }
  const sampling=sample(candidates.sort((a,b)=>b.tx-a.tx).slice(0,9)).catch(()=>[])
  const active=Object.fromEntries(Object.entries(sources).filter(([,v]:any)=>now-v.at<1800000))
  const picks=assign(active,prev,[config[0]?.mint,config[0]?.preview_mint],now)
  // Oldest-first gives a missed market the next slot after upstream throttling.
  const batch=Object.keys(picks).map(Number).sort((a,b)=>(prev.get(a)?.summary.at||0)-(prev.get(b)?.summary.at||0)).slice(0,2)
  if(chart&&!limited){
   try{
    const fills=(await market('pools/'+chart.pool+'/trades')).data.filter((x:any)=>{
     const f=x?.attributes
     const tokens=[f?.from_token_address,f?.to_token_address]
     return !f?.is_anomalous&&tokens.includes(official)&&tokens.includes('So11111111111111111111111111111111111111112')
    }).slice(0,300)
    if(fills.length)await db('hz_chart?on_conflict=channel','POST',{channel:'official',...chart,checked_at:new Date().toISOString(),fills})
    batch.pop()
   }catch(e){errors.push('chart '+String(e).slice(0,45))}
  }
  const results=limited||paused?[]:await Promise.all(batch.map(async ch=>{
   const m=picks[ch]
   if(!m)return null
   try{
    const rows=(await market('pools/'+m.pool+'/trades')).data
    if(!Array.isArray(rows))throw Error('invalid feed')
    return observe(ch,{...m,source:'index'},rows,prev.get(ch),Date.now())
   }catch(e){errors.push(String(e).slice(0,60));return null}
  }))
  const ok=results.filter(Boolean)
  const fresh=await sampling
  const indexes=ok.length
  const taken=new Set(ok.map((x:any)=>x.summary.mint))
  const spaces=current.filter((r:any)=>![7,8].includes(r.channel)&&now-r.summary.start>=90000&&!ok.some((x:any)=>x.channel===r.channel))
   .sort((a:any,b:any)=>a.summary.at-b.summary.at)
  for(const hit of fresh){
   if(!spaces.length||ok.length>=3)break
   if(taken.has(hit.market.mint))continue
   const slot=spaces.shift()
   const record=observe(slot.channel,{...hit.market,start:now,source:'chain'},hit.rows,slot,Date.now())
   if(record.summary.n>=5){ok.push(record);taken.add(record.summary.mint)}
  }
  if(ok.length)await db('hz_observations?on_conflict=channel','POST',ok)
  await db('hz_watch_state?id=eq.1&seq=eq.'+state.seq,'PATCH',{sources,pause_until:limited?new Date(Date.now()+75000).toISOString():paused?state.pause_until:null})
  return reply({updated:ok.length,indexes,stream:ok.length-indexes,tracked:candidates.length,errors})
 }catch(e){return reply({error:String(e).slice(0,80)},500)}
})
