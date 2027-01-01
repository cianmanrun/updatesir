-- Shared public-market observations. No access to the operator, campaigns or CA.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.hz_observations(
 channel smallint primary key check(channel between 1 and 12),
 summary jsonb not null, evidence jsonb not null, journal jsonb not null,
 checked_at timestamptz not null default now()
);
create table if not exists public.hz_watch_state(
 id int primary key check(id=1), seq bigint not null default 0, token uuid,
 expires timestamptz, sources jsonb not null default '{}', pause_until timestamptz
);
insert into public.hz_watch_state(id) values (1) on conflict do nothing;
alter table public.hz_watch_state enable row level security;
alter table public.hz_observations enable row level security;
revoke all on public.hz_watch_state, public.hz_observations from public,anon,authenticated;
grant select on public.hz_observations to anon,authenticated;
grant select,insert,update on public.hz_observations to service_role;
grant select,update on public.hz_watch_state to service_role;
drop policy if exists hz_view_watch on public.hz_observations;
create policy hz_view_watch on public.hz_observations for select to anon,authenticated using(true);
create or replace function public.hz_watch_tick() returns void language plpgsql security definer set search_path='' as $$
declare tok uuid;
begin
 update public.hz_watch_state set seq=seq+1,token=gen_random_uuid(),expires=now()+interval '18 seconds'
 where id=1 and coalesce(pause_until,now())<=now() returning token into tok;
 if tok is null then return; end if;
 perform net.http_post(url:='https://pogzvrauvophhmeqxhsj.supabase.co/functions/v1/hostzero-watch',
  headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('ticket',tok),timeout_milliseconds:=17500);
end $$;
revoke all on function public.hz_watch_tick() from public,anon,authenticated;
commit;
-- Once the Edge Function is deployed run watch-start.sql.
