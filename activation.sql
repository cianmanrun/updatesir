-- Only an administrator can change the mint. The worker holds no signing key.
begin;
create table if not exists public.hz_activation (
 channel text primary key references public.hostzero_public_v1(channel),
 mint text not null, epoch bigint not null, attempts integer default 0 not null,
 phase text not null default 'pending' check(phase in ('pending','scanning','retry','active')),
 next_try timestamptz default now(), cursor_sig text, signature text, signer text,
 checked_at timestamptz, detail text
);
create table if not exists public.hz_activation_tickets (
 token uuid primary key default gen_random_uuid(),
 channel text not null, epoch bigint not null, attempt integer not null,
 expires timestamptz default now()+interval '70 seconds'
);
alter table public.hz_activation enable row level security;
alter table public.hz_activation_tickets enable row level security;
revoke all on public.hz_activation,public.hz_activation_tickets from public,anon,authenticated;
grant select on public.hz_activation to anon,authenticated;
drop policy if exists hz_activation_read on public.hz_activation;
create policy hz_activation_read on public.hz_activation for select to anon,authenticated using(channel='official');

create or replace function public.hz_activation_tick() returns void language plpgsql security definer set search_path='' as $$
declare tok uuid; a public.hz_activation;
begin
 delete from public.hz_activation_tickets where expires<=now();
 for a in select * from public.hz_activation where next_try<=now() for update skip locked loop
  update public.hz_activation set next_try=now()+interval '75 seconds',attempts=attempts+1 where channel=a.channel;
  insert into public.hz_activation_tickets(channel,epoch,attempt) values(a.channel,a.epoch,a.attempts+1) returning token into tok;
  perform net.http_post(url:='https://pogzvrauvophhmeqxhsj.supabase.co/functions/v1/hostzero-v1',
    headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('action','activate','ticket',tok),timeout_milliseconds:=50000);
 end loop;
end $$;

create or replace function public.hz_mint_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.mint is not distinct from old.mint then return new; end if;
 delete from public.hz_activation where channel=new.channel;
 if new.mint is not null then
  insert into public.hz_activation(channel,mint,epoch) values(new.channel,new.mint,new.revision);
  perform public.hz_activation_tick();
 end if;
 return new;
end $$;
drop trigger if exists hz_mint_activation on public.hostzero_public_v1;
create trigger hz_mint_activation after insert or update of mint on public.hostzero_public_v1
 for each row execute function public.hz_mint_changed();
create or replace function public.hz_activation_take(ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.hz_activation_tickets; a public.hz_activation;
begin
 delete from public.hz_activation_tickets where token=ticket and expires>now() returning * into t;
 if not found then return null; end if;
 select * into a from public.hz_activation where channel=t.channel and epoch=t.epoch and attempts=t.attempt;
 if not found then return null; end if;
 return to_jsonb(a);
end $$;
create or replace function public.hz_activation_complete(task jsonb,result jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.hz_activation; sig text:=result->>'signature'; owner text:=result->>'signer';
begin
 select * into a from public.hz_activation where channel=task->>'channel' and epoch=(task->>'epoch')::bigint
 and attempts=(task->>'attempts')::int and mint=task->>'mint' and phase<>'active' for update;
 if not found then return false; end if;
 if sig is not null then
  if a.channel='official' then
   insert into public.hz_receipts(signature,campaign,mint,kind,signer,slot,block_time,metadata)
   values(sig,sig,a.mint,'campaign',owner,(result->>'slot')::bigint,(result->>'block_time')::timestamptz,
    result->'metadata'||'{"external":true}'::jsonb) on conflict(signature) do nothing;
   if not exists(select 1 from public.hz_receipts where signature=sig and mint=a.mint and signer=owner
      and kind in ('launch','campaign') and campaign=sig) then raise exception 'Root receipt conflict'; end if;
  end if;
  update public.hz_activation set phase='active',checked_at=now(),signature=sig,signer=owner,cursor_sig=null,next_try=null,detail=null where channel=a.channel;
 else
  update public.hz_activation set phase=case when result?'cursor' then 'scanning' else 'retry' end,
    cursor_sig=coalesce(result->>'cursor',cursor_sig),checked_at=now(),detail=result->>'detail',
    next_try=now()+case when result?'cursor' or attempts<6 then interval '6 seconds' when attempts<25 then interval '50 seconds' else interval '15 minutes' end
   where channel=a.channel;
 end if;
 return true;
end $$;
revoke all on function public.hz_activation_tick(),public.hz_mint_changed(),public.hz_activation_take(uuid),public.hz_activation_complete(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.hz_activation_take(uuid),public.hz_activation_complete(jsonb,jsonb) to service_role;
select cron.schedule('hostzero-official-activation-v1','10 seconds','select public.hz_activation_tick()');
notify pgrst,'reload schema';
commit;
