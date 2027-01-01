alter table public.hostzero_public_v1 add column if not exists preview_mint text
  check(preview_mint ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$' and mint is null or preview_mint is null);
create or replace function public.hz_close_preview() returns trigger language plpgsql set search_path='' as $$
begin
 new.preview_mint=null;
 return new;
end $$;
drop trigger if exists hz_end_preview on public.hostzero_public_v1;
create trigger hz_end_preview before update of mint on public.hostzero_public_v1 for each row execute function public.hz_close_preview();
notify pgrst,'reload schema';
