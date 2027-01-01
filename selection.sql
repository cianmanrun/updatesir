-- Apply after activation.sql, worker.sql and watch.sql. No DML grants for visitors.
begin;
create table if not exists public.hz_selection (
 enrollment text primary key references public.hz_receipts(signature),
 channel smallint not null check(channel between 0 and 12),
 observed_at timestamptz, source_mint text, source_tx text, buys int, sells int,
 captured_at timestamptz not null default now(),
 check(channel=0 or (source_tx is not null and source_mint is not null and observed_at is not null))
);
alter table public.hz_selection enable row level security;
revoke all on public.hz_selection from public,anon,authenticated;
grant select on public.hz_selection to anon,authenticated,service_role;
drop policy if exists hz_selection_read on public.hz_selection;
create policy hz_selection_read on public.hz_selection for select to anon,authenticated using(true);

-- Freeze evidence at confirmed registration. Later swaps and rotations cannot rewrite a cohort.
create or replace function public.hz_snapshot_join() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists (select from public.hz_activation a where a.channel='official'
   and a.phase='active' and a.signature=new.campaign and a.mint=new.mint) then return new; end if;
 insert into public.hz_selection(enrollment,channel,observed_at,source_mint,source_tx,buys,sells)
 select new.signature,o.channel,o.checked_at,o.summary->>'mint',e->>'sig',(e->>'b')::int,(e->>'s')::int
 from public.hz_observations o cross join lateral jsonb_array_elements(o.evidence) e
 where o.checked_at between now()-interval '190 seconds' and now()
   and o.summary->>'mint'<>new.mint and e->>'a'=new.signer and e->>'hit'='true'
   and e->>'sig' ~ '^[1-9A-HJ-NP-Za-km-z]{64,90}$'
 order by o.checked_at desc,o.channel limit 1;
 if not found then insert into public.hz_selection(enrollment,channel) values(new.signature,0); end if;
 return new;
end $$;
revoke all on function public.hz_snapshot_join() from public,anon,authenticated;
drop trigger if exists hz_snapshot_enrollment on public.hz_receipts;
create trigger hz_snapshot_enrollment after insert on public.hz_receipts
 for each row when (new.kind='join') execute function public.hz_snapshot_join();

-- Mark a completed observation only after the worker has finished its page walk.
create table if not exists public.hz_closed_sample(
 delivery text primary key references public.hz_receipts(signature),
 closed_at timestamptz not null
);
alter table public.hz_closed_sample enable row level security;
revoke all on public.hz_closed_sample from public,anon,authenticated;
grant select on public.hz_closed_sample to anon,authenticated,service_role;
drop policy if exists hz_closed_read on public.hz_closed_sample;
create policy hz_closed_read on public.hz_closed_sample for select to anon,authenticated using(true);
create or replace function public.hz_close_followup() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.last_error is null and new.page_before is null and new.scanned_at is not null then
  insert into public.hz_closed_sample(delivery,closed_at)
  select d.signature,new.scanned_at from public.hz_receipts d join public.hz_followup f on f.delivery=d.signature
  where d.signature=new.delivery and d.kind='delivery' and d.metadata->>'destination' is not null
   and least(f.observed_at,new.scanned_at)>=d.block_time+interval '7 days'
  on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function public.hz_close_followup() from public,anon,authenticated;
drop trigger if exists hz_finish_window on public.hz_tasks;
create trigger hz_finish_window after update of scanned_at on public.hz_tasks
 for each row execute function public.hz_close_followup();

create or replace view public.hz_decisions with(security_invoker=true) as
select j.campaign,j.mint,j.signature,j.signer,j.slot,j.created_at,j.block_time,
 coalesce(s.channel,0) as channel,s.observed_at,s.source_mint,s.source_tx,s.buys,s.sells,
 d.signature as delivery,d.block_time as delivered_at,f.purchase,f.bought_at,f.balance,f.observed_at as last_check,
 x.closed_at,
 (f.purchase is not null and f.bought_at>d.block_time and f.bought_at<=d.block_time+interval '7 days') is true as bought
from public.hz_receipts j
join public.hz_activation a on a.channel='official' and a.phase='active' and a.mint=j.mint and a.signature=j.campaign
left join public.hz_selection s on s.enrollment=j.signature
left join public.hz_receipts d on d.kind='delivery' and d.campaign=j.campaign and d.mint=j.mint and d.recipient=j.signer
left join public.hz_followup f on f.delivery=d.signature
left join public.hz_closed_sample x on x.delivery=d.signature
where j.kind='join' and j.signer<>a.signer;

create or replace view public.hz_effectiveness with(security_invoker=true) as
with groups as (
 select campaign,channel,count(*) as enrolled,count(delivery) as sent,count(closed_at) as completed,
  count(*) filter(where closed_at is not null and bought) as wins,
  count(*) filter(where purchase is not null) as later_buys
 from public.hz_decisions group by campaign,channel
), stats as (
 select *,sum(completed) over(partition by campaign) as population,
 sum(wins) over(partition by campaign) as positives from groups
)
select *,case when population>=30 and completed>=5 and positives>0 and positives<population
 then round((wins+10.0*positives/population)/(completed+10),6) end as estimate
from stats;

create or replace view public.hz_priority with(security_invoker=true) as
with eligible as (
 select d.*,g.completed,g.estimate,
  d.created_at<=now()-interval '15 minutes' as aged,
  case when g.population>=30 and g.positives>0 and g.positives<g.population
   then coalesce(g.estimate,g.positives/g.population)
   else (d.channel<>0)::int::numeric end as weight
 from public.hz_decisions d join public.hz_effectiveness g using(campaign,channel)
 where d.delivery is null
)
select *,row_number() over(partition by campaign order by aged desc,
 case when not aged then weight end desc,slot,signature) as position
from eligible;
revoke all on public.hz_decisions,public.hz_effectiveness,public.hz_priority from public,anon,authenticated;
grant select on public.hz_decisions,public.hz_effectiveness,public.hz_priority to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
