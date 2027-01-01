const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
test('official queue: consent, attribution, fairness, final delivery and seven-day feedback',async t=>{
 const pg=new PGlite();
 t.after(()=>pg.close());
 const sql=path=>fs.readFileSync(path,'utf8').trim();
 const get=async text=>(await pg.query(text)).rows;
 await pg.exec(`
 create role anon; create role authenticated; create role service_role;
 ${sql('operations.sql').split('create table if not exists public.hz_limits')[0]}commit;
 ${sql('operations.sql').split('create table if not exists public.hz_followup')[1].split('alter table')[0].replace(/^\s*\(/,'create table public.hz_followup(')}
 create table public.hz_activation(channel text,phase text,mint text,signature text,signer text);
 create table public.hz_tasks(delivery text,scanned_at timestamptz,last_error text,page_before text);
 create table public.hz_observations(channel smallint,summary jsonb,evidence jsonb,checked_at timestamptz);
 grant select on public.hz_receipts,public.hz_activation,public.hz_followup to anon;
 `);
 await pg.exec(sql('selection.sql'));await pg.exec(sql('selection.sql'));
 const roll=async()=>get('select signer,channel,position from hz_priority order by position');
 await pg.exec(`
 insert into hz_activation values('official','active','mint','camp','creator');
 insert into hz_observations select 2,'{"mint":"pool"}',
 jsonb_build_array(jsonb_build_object('a','match','hit',true,'sig',repeat('Z',88),'b',2,'s',0)),now();
 insert into hz_observations select 3,'{"mint":"pool"}',
 jsonb_build_array(jsonb_build_object('a','old','hit',true,'sig',repeat('X',88),'b',2,'s',0)),now()-interval '20 minutes';
 `);
 assert.deepEqual(await roll(),[]);
 await pg.exec(`
 insert into hz_receipts(signature,kind,mint,signer,campaign,slot,block_time) values
 ('a','join','mint','old','camp',1,now()),('b','join','mint','match','camp',2,now()),
 ('c','join','mint','other','different',3,now()),('d','join','mint','creator','camp',4,now()),
 ('e','join','wrong','wrong','camp',5,now());
 delete from hz_observations;
 set role anon;
 `);
 assert.deepEqual((await roll()).map(x=>[x.signer,x.channel]),[['match',2],['old',0]]);
 await assert.rejects(pg.query('delete from hz_selection'));
 await pg.exec("reset role;update hz_receipts set created_at=now()-interval '16 minutes' where signature='a'");
 assert.equal((await roll())[0].signer,'old');
 await pg.exec(`insert into hz_receipts(signature,kind,mint,signer,campaign,recipient,slot,block_time,metadata)
 values ('s','delivery','mint','sender','camp','match',8,now(),'{"destination":"account"}');`);
 assert.deepEqual((await roll()).map(x=>x.signer),['old']);
 assert.equal((await get('select estimate from hz_effectiveness where channel=2'))[0].estimate,null);
 await pg.exec(`
 insert into hz_receipts(signature,kind,mint,signer,campaign,slot,block_time)
 select 'j'||i,'join','mint','w'||i,'camp',100+i,now()-interval '10 days' from generate_series(1,32) i;
 update hz_selection set channel=2,observed_at=now(),source_mint='pool',source_tx=repeat('A',88) where enrollment in (select 'j'||i from generate_series(1,16)i);
 insert into hz_receipts(signature,kind,mint,signer,campaign,recipient,slot,block_time,metadata)
 select 's'||i,'delivery','mint','sender','camp','w'||i,300+i,now()-interval '9 days','{"destination":"account"}' from generate_series(1,32) i;
 insert into hz_followup(delivery,slot,balance,purchase,bought_at)
 select 's'||i,500+i,'0',case when i<=11 then 'tx'||i end,
 case when i<=10 then now()-interval '8 days' when i=11 then now()-interval '1 day' end from generate_series(1,32)i;
 insert into hz_tasks(delivery,page_before) select 's'||i, case when i=32 then 'more' end from generate_series(1,32)i;
 update hz_tasks set scanned_at=now();
 `);
 const stats=await get('select channel,completed,wins,estimate from hz_effectiveness order by channel');
 assert.equal(+stats[0].completed,15);assert.equal(+stats[1].completed,16);assert.equal(+stats[1].wins,10);
 assert.ok(+stats[1].estimate>+stats[0].estimate);
 await pg.exec("update hz_activation set phase='pending'");
 assert.equal((await roll()).length,0);
});
