begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.hz_tasks(
 delivery text primary key references public.hz_receipts(signature),
 due_at timestamptz not null default now(),
 attempts int not null default 0, last_error text,
 scanned_at timestamptz
);
create index if not exists hz_due_at on public.hz_tasks(due_at);
create table if not exists public.hz_wake (
 token uuid primary key default gen_random_uuid(),
 expires timestamptz not null default now()+interval '75 seconds'
);
alter table public.hz_tasks enable row level security;
alter table public.hz_wake enable row level security;
revoke all on public.hz_wake,public.hz_tasks from public,anon,authenticated;
grant select,update on public.hz_tasks to service_role;
create or replace function public.hz_queue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind='delivery' then insert into public.hz_tasks(delivery) values(new.signature) on conflict do nothing; end if;
 return new;
end $$;
revoke all on function public.hz_queue() from public,anon,authenticated;
drop trigger if exists hz_delivery_task on public.hz_receipts;
create trigger hz_delivery_task after insert on public.hz_receipts for each row execute function public.hz_queue();
insert into public.hz_tasks(delivery) select signature from public.hz_receipts where kind='delivery' on conflict do nothing;
create or replace function public.hz_take(ticket uuid) returns table(delivery text) language plpgsql security definer set search_path='' as $$
begin
 delete from public.hz_wake where token=ticket and expires>now();
 if not found then raise exception 'Invalid or expired worker ticket'; end if;
 return query with claim as (select q.delivery from public.hz_tasks q where q.due_at<=now() order by q.due_at limit 3 for update skip locked)
 update public.hz_tasks as t set due_at=now()+interval '3 minutes', attempts=t.attempts+1
 from claim where claim.delivery=t.delivery returning t.delivery;
end $$;
revoke all on function public.hz_take(uuid) from public,anon,authenticated;
grant execute on function public.hz_take(uuid) to service_role;
create or replace function public.hz_tick() returns void language plpgsql security definer set search_path='' as $$
declare tok uuid;
begin
 delete from public.hz_wake where expires<=now();
 if not exists(select 1 from public.hz_tasks where due_at<=now()) then return; end if;
 insert into public.hz_wake default values returning token into tok;
 perform net.http_post(url:='https://pogzvrauvophhmeqxhsj.supabase.co/functions/v1/hostzero-v1',
   headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('action','worker','ticket',tok),timeout_milliseconds:=50000);
end $$;
revoke all on function public.hz_tick() from public,anon,authenticated;
select cron.schedule('hostzero-delivery-observer-v1','* * * * *','select public.hz_tick()');
commit;

-- Train on complete seven-day observation windows only. Features use signed
-- invitation depth and earlier, already observed purchase evidence.
create index if not exists hz_recipient_time on public.hz_receipts(recipient,slot) where kind='delivery';
create or replace view public.hz_rank with(security_invoker=true) as
with features as (
 select j.campaign,j.signer,j.generation,j.signature,j.slot,j.block_time,
        d.signature as sent,d.block_time as delivered_at,
        (f.bought_at<=d.block_time+interval '7 days') is true as bought,
        f.observed_at,
        exists(select from public.hz_receipts p join public.hz_followup fp on fp.delivery=p.signature
               where p.kind='delivery' and p.recipient=j.signer and fp.bought_at<j.block_time) as has_history
 from public.hz_receipts j
 left join public.hz_receipts d on d.kind='delivery' and d.campaign=j.campaign and d.recipient=j.signer
 left join public.hz_followup f on f.delivery=d.signature
 where j.kind='join'
), segments as (
 select *, least(3,generation) as tier from features
), training as (
 select tier,has_history,count(*) n,count(*) filter(where bought) wins
 from segments where delivered_at<=now()-interval '7 days'
 and observed_at>=delivered_at+interval '7 days'
 group by tier,has_history
), totals as (
 select coalesce(sum(n),0) n,coalesce(sum(wins),0) wins from training
)
select s.signature,s.campaign,s.signer,s.has_history,s.generation,s.tier,
       coalesce(t.n,0) as observations,coalesce(t.wins,0) as matches,
       g.n as population, g.wins as positives,
       case when g.n>=30 and g.wins>0 and g.wins<g.n and t.n>=5
       then round((t.wins+10.0*g.wins/g.n)/(t.n+10.0),6) end as score
from segments s left join training t on t.tier=s.tier and t.has_history=s.has_history
cross join totals g where sent is null;
revoke all on public.hz_rank from public,anon,authenticated;
grant select on public.hz_rank to anon,authenticated,service_role;



alter table public.hz_tasks add column if not exists checkpoint text;
alter table public.hz_tasks add column if not exists page_before text;
alter table public.hz_tasks add column if not exists page_head text;
