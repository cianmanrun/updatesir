begin;
create table if not exists public.hz_receipts (
 signature text primary key,
 kind text not null check(kind in ('launch','campaign','join','delivery')),
 mint text not null, signer text not null, campaign text not null,
 recipient text, parent text, generation integer not null default 0,
 slot bigint not null, block_time timestamptz not null, metadata jsonb not null default '{}',
 created_at timestamptz not null default now()
);
create unique index if not exists hz_one_accept on public.hz_receipts(campaign,signer) where kind='join';
create unique index if not exists hz_one_delivery on public.hz_receipts(campaign,recipient) where kind='delivery';
create unique index if not exists hz_one_coin on public.hz_receipts(mint) where kind='launch';
create index if not exists hz_scope on public.hz_receipts(mint,slot desc);
create table if not exists public.hz_limits (
 name text primary key, hits int not null, expires timestamptz not null
);
alter table public.hz_receipts enable row level security;
alter table public.hz_limits enable row level security;
revoke all on public.hz_receipts,public.hz_limits from public,anon,authenticated;
grant select on public.hz_receipts to anon,authenticated;
grant select,insert on public.hz_receipts to service_role;
drop policy if exists hz_read_receipts on public.hz_receipts;
create policy hz_read_receipts on public.hz_receipts for select to anon,authenticated using(true);
create or replace function public.hz_throttle(bucket text,seconds int,ceiling int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare total int;
begin
 insert into public.hz_limits as l values(bucket,1,now()+make_interval(secs=>seconds))
 on conflict(name) do update set hits=case when l.expires<now() then 1 else l.hits+1 end,
 expires=case when l.expires<now() then excluded.expires else l.expires end returning hits into total;
 if random()<0.005 then delete from public.hz_limits where expires<now(); end if;
 return total<=ceiling;
end $$;
revoke all on function public.hz_throttle(text,int,int) from public,anon,authenticated;
grant execute on function public.hz_throttle(text,int,int) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('hostzero-art','hostzero-art',true,1048576,array['image/png','image/jpeg','image/webp','application/json']) on conflict do nothing;
do $$ begin if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='hz_receipts') then
alter publication supabase_realtime add table public.hz_receipts; end if; end $$;
commit;
create table if not exists public.hz_snapshots(
 mint text not null,slot bigint not null,created_at timestamptz not null default now(),rows jsonb not null,primary key(mint,slot)
);
alter table public.hz_snapshots enable row level security;
revoke all on public.hz_snapshots from public,anon,authenticated;
grant select,insert on public.hz_snapshots to service_role;
create table if not exists public.hz_followup(
 delivery text primary key references public.hz_receipts(signature),
 slot bigint not null, balance text not null, purchase text, bought_at timestamptz,
 observed_at timestamptz not null default now()
);
alter table public.hz_followup enable row level security;
revoke all on public.hz_followup from public,anon,authenticated;
grant select on public.hz_followup to anon,authenticated;
grant select,insert,update on public.hz_followup to service_role;
drop policy if exists hz_follow_read on public.hz_followup;
create policy hz_follow_read on public.hz_followup for select to anon,authenticated using(true);
create or replace function public.hz_follow_write(delivery_id text,observed_slot bigint,observed_balance text,purchase_id text,tx_time timestamptz)
returns void language sql security definer set search_path='' as $$
 insert into public.hz_followup as t(delivery,slot,balance,purchase,bought_at)
 values(delivery_id,observed_slot,observed_balance,purchase_id,tx_time)
 on conflict(delivery) do update set balance=case when excluded.slot>=t.slot then excluded.balance else t.balance end,
 slot=greatest(t.slot,excluded.slot),purchase=coalesce(t.purchase,excluded.purchase),bought_at=coalesce(t.bought_at,excluded.bought_at),observed_at=now()
$$;
revoke all on function public.hz_follow_write(text,bigint,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.hz_follow_write(text,bigint,text,text,timestamptz) to service_role;
