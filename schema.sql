begin;
create table if not exists public.hostzero_public_v1 (
  channel text primary key check (channel in ('official','check')),
  mint text check(mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  handle text check(handle ~ '^[A-Za-z0-9_]{1,15}$'),
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);
create table if not exists public.hostzero_data_v1 (
  channel text primary key references public.hostzero_public_v1(channel),
  payload jsonb not null check(payload->>'project'='HostZero' and jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now()
);
alter table public.hostzero_public_v1 enable row level security;
alter table public.hostzero_data_v1 enable row level security;
revoke all on public.hostzero_public_v1,public.hostzero_data_v1 from public,anon,authenticated;
grant select on public.hostzero_public_v1,public.hostzero_data_v1 to anon,authenticated;
drop policy if exists hz_public_read on public.hostzero_public_v1;
create policy hz_public_read on public.hostzero_public_v1 for select to anon,authenticated using(true);
drop policy if exists hz_data_read on public.hostzero_data_v1;
create policy hz_data_read on public.hostzero_data_v1 for select to anon,authenticated using(true);
insert into public.hostzero_public_v1(channel) values ('official'),('check') on conflict do nothing;
do $$ declare n text; begin
 foreach n in array array['hostzero_public_v1','hostzero_data_v1'] loop
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=n) then
  execute format('alter publication supabase_realtime add table public.%I',n);
 end if;
 end loop;
end $$;
commit;
