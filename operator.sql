begin;
create table if not exists public.hz_operator (
 mint text primary key, campaign text not null references public.hz_receipts(signature),
 updated_at timestamptz not null default now(), report jsonb not null, proof text not null
);
alter table public.hz_operator enable row level security;
revoke all on public.hz_operator from public,anon,authenticated;
grant select on public.hz_operator to anon,authenticated;
drop policy if exists hz_operator_read on public.hz_operator;
create policy hz_operator_read on public.hz_operator for select to anon,authenticated using(
 exists(select 1 from public.hostzero_public_v1 where channel='official' and mint=hz_operator.mint));
create or replace function public.hz_report(report_body jsonb,proof_sig text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.hz_activation a where a.channel='official' and a.phase='active' and a.mint=report_body->>'mint' and a.signature=report_body->>'campaign') then return false;end if;
 insert into public.hz_operator(mint,campaign,report,proof) values(report_body->>'mint',report_body->>'campaign',report_body,proof_sig)
 on conflict (mint) do update set report=excluded.report,campaign=excluded.campaign,updated_at=now(),proof=excluded.proof
 where (hz_operator.report->>'stamp')::bigint < (excluded.report->>'stamp')::bigint;
 return found;
end $$;
revoke all on function public.hz_report(jsonb,text) from public,anon,authenticated;
grant execute on function public.hz_report(jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
