'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const H=require('./engine.js');
test('correct open, close, extrema, volume sides and time buckets',()=>{
 const rows=[{time:12000,price:6,sol:2,buy:true},{time:9000,price:8,sol:1,buy:false},{time:7000,price:5,sol:3,buy:true}];
 assert.deepEqual(H.candles(rows,5),[{t:5000,o:5,h:8,l:5,c:8,b:3,s:1,n:2},{t:10000,o:6,h:6,l:6,c:6,b:2,s:0,n:1}]);
 assert.equal(H.candles(rows,60).length,1);
 assert.deepEqual(H.candles([],1),[]);
});
test('wallet overlap and repeat activity',()=>{
 const {wallets,buys,sells}=H.rollup([{time:6,wallet:'a',buy:true,market:'one',sol:2},{time:5,wallet:'a',buy:true,market:'two',sol:1},{time:1,wallet:'b',buy:false,market:'two',sol:5}]);
 assert.equal(wallets.length,2);assert.equal(wallets[0].markets.size,2);assert.equal(wallets[0].buys,2);assert.equal(buys,3);assert.equal(sells,5)
});
test('filter duplicated fills, flagged trades, unrelated tokens and invalid prices',()=>{
 const market={mint:'A'.repeat(44),symbol:'EXAMPLE'};
 const row={id:'one',attributes:{tx_hash:'B'.repeat(88),tx_from_address:'C'.repeat(44),block_timestamp:'2026-04-01T01:00:00Z',from_token_address:'So11111111111111111111111111111111111111112',to_token_address:market.mint,kind:'buy',from_token_amount:'0.005',price_to_in_usd:'0.002'}};
 const mutate=(id,x)=>({id,attributes:{...row.attributes,...x}});
 const fills=H.parse([row,row,mutate('two',{is_anomalous:true}),mutate('three',{to_token_address:'Z'}),mutate('four',{price_to_in_usd:'NaN'})],market);
 assert.equal(fills.length,1);assert.equal(fills[0].sol,.005);
});
test('campaign cost limits',()=>{
 assert.equal(H.budget(1,.001,80).count,800);
 assert.equal(H.budget(1,0,80),null);
 assert.equal(H.budget(-2,.001,100),null)
});
test('document links, unconfigured contract and local assets',()=>{
 const markup=fs.readFileSync('index.html','utf8');
 const js=fs.readFileSync('app.js','utf8');
 const docs=vm.runInNewContext(fs.readFileSync('guide.js','utf8')+'\nguide');
 for(const [,file] of markup.matchAll(/(?:src|href)="([^"?]+)/g))if(!file.startsWith('#')){
  if(file.startsWith('https://'))assert.equal(file,'https://'+fs.readFileSync('CNAME','utf8').trim()+'/');
  else assert.ok(fs.existsSync(file),file);
 }
 for(const [,group,slug] of js.matchAll(/link\('(docs|terms|privacy)\/([\w-]+)'/g))assert.ok(docs[group].some(x=>x[0]===slug),slug);
 assert.ok(markup.includes('X: <b>TBA')&&markup.includes('CA: <b>TBA'));
});

test('only accept exact GUEST mint paired with SOL, even when an unrelated pool is larger',()=>{
 const mint='A'.repeat(44),foreign='B'.repeat(44),sol='So11111111111111111111111111111111111111112';
 const make=(a,q,r)=>({relationships:{base_token:{data:{id:'solana_'+a}},quote_token:{data:{id:'solana_'+q}}},attributes:{address:a,reserve_in_usd:r}});
 const bad={data:[make(foreign,sol,50000),make(mint,foreign,20000)]};
 assert.equal(H.official(bad,mint),null);
 const feed={data:[...bad.data,make(mint,sol,2)]};
 assert.equal(H.official(feed,''),null);
 assert.equal(H.official(feed,mint).pool,mint);
 assert.equal(H.official(feed,mint).symbol,'GUEST');
});
test('reject records from other projects, foreign mints and unsigned listings',()=>{
 const mint='A'.repeat(44),other='B'.repeat(44),signature='C'.repeat(88);
 const row={mint,signature,project:'HostZero'};
 const data={...row,holders:[row,{...row,mint:other},{...row,project:'other'}],launches:[{...row,mint:other,project:'other'},{...row,signature:null}],events:[{...row,mint:other}]};
 assert.equal(H.dashboard(data,other),null);
 const filtered=H.dashboard(data,mint);
 assert.deepEqual(filtered.holders,[row]);assert.deepEqual(filtered.launches,[]);assert.deepEqual(filtered.events,[]);
});
test('no token discovery or secondary feed in the shipped frontend',()=>{
 const js=fs.readFileSync('app.js','utf8');
 assert.doesNotMatch(js,/dexes\/|token-profiles|dexscreener|worldwide trades|public market scan/i);
 assert.match(js,/if\(!HZ.mint\(cfg.market\)\)return/);
});
const eventMint='A'.repeat(44);
const delivered={kind:'delivery',wallet:'B'.repeat(44),mint:eventMint,signature:'C'.repeat(88),time:'2026-09-05T12:00:00Z',finalized:true};
test('first finalized receipt per wallet, only on this mint',()=>{
 const entries=[{...delivered,time:'2026-09-06T13:00:00Z'},delivered,
  {...delivered,finalized:false,wallet:'D'.repeat(44)},
  {...delivered,mint:'E'.repeat(44),wallet:'F'.repeat(44)},
  {...delivered,wallet:'G'.repeat(44),time:'not a date'}];
 assert.deepEqual(H.infections(entries,eventMint).map(x=>x.time),[delivered.time]);
 assert.deepEqual(H.infections(entries,''),[]);
});
test('receipt alone does not prove adoption, buying or an invitation',()=>{
 const status=fields=>H.infections([{...delivered,...fields}],eventMint)[0];
 assert.equal(status({}).outcome,'unknown');
 assert.equal(status({balance:0}).outcome,'exited');
 assert.equal(status({balance:1}).outcome,'holding');
 const proof={purchaseSignature:'D'.repeat(88),purchaseTime:'2026-09-05T15:00:00Z'};
 assert.equal(status(proof).outcome,'bought');
 assert.equal(status({...proof,purchaseTime:delivered.time}).outcome,'unknown');
 assert.equal(status({...proof,purchaseSignature:delivered.signature}).outcome,'unknown');
 const accepted={accepted:true,parent:'F'.repeat(44),acceptanceSignature:'E'.repeat(88)};
 assert.equal(status(accepted).accepted,true);
 assert.equal(status({...accepted,parent:delivered.wallet}).accepted,false);
});
test('UTC chart windows preserve gaps and never invent empty bars',()=>{
 const p=H.windowed([],5000,3,16432);
 assert.deepEqual(p,[{t:5000},{t:10000},{t:15000}]);
 const bars=H.windowed([{t:5000,c:1},{t:15000,c:3}],5000,3,94850);
 assert.deepEqual(bars,[{t:5000,c:1},{t:10000},{t:15000,c:3}]);
 assert.equal(H.windowed([{t:35000,n:1}],5000,18,61000).filter(b=>b.n).length,1)
});

test('public link cards use the GUEST banner on the Pages custom domain',()=>{
 const page=fs.readFileSync('index.html','utf8').split('</head>')[0]
 const origin='https://'+fs.readFileSync('CNAME','utf8').trim()
 const field=name=>page.match(new RegExp('<meta (?:property|name)="'+name+'" content="([^"]+)"'))?.[1]
 assert.equal(field('twitter:card'),'summary_large_image')
 assert.equal(field('og:url'),origin+'/')
 assert.equal(field('twitter:image'),field('og:image'))
 const img=new URL(field('og:image'))
 assert.equal(img.origin,origin)
 const png=fs.readFileSync('.'+img.pathname)
 assert.equal(png.readUInt32BE(16),1200)
 assert.equal(png.readUInt32BE(20),600)
 assert.ok(png.length<5e6)
 assert.equal(field('twitter:image:alt'),field('og:image:alt'))
})
