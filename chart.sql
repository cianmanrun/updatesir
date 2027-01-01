-- One rotating, read-only cache for exact-market indexed swaps.
begin;
create table if not exists public.hz_chart(
 channel text primary key check (channel='official'), mint text not null, pool text not null,
 checked_at timestamptz not null, fills jsonb not null check(jsonb_array_length(fills)<=300)
);
alter table public.hz_chart enable row level security;
revoke all on public.hz_chart from public,anon,authenticated;
grant select on public.hz_chart to anon,authenticated;
grant select,insert,update on public.hz_chart to service_role;
drop policy if exists hz_chart_read on public.hz_chart;
create policy hz_chart_read on public.hz_chart for select to anon,authenticated using(
 exists(select 1 from public.hostzero_public_v1 c where c.channel='official' and coalesce(c.mint,c.preview_mint)=hz_chart.mint)
);
notify pgrst,'reload schema';
commit;
