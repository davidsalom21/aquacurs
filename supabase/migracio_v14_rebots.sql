-- v14: correus de famílies que reboten (l'adreça no existeix, bústia plena de forma permanent…).
-- Es comparen per adreça: quan recepció corregeix el correu d'un alumne, deixa d'eixir en roig.
create table if not exists public.correus_rebotats (
  email text primary key,            -- sempre en minúscules
  motiu text,
  detectat timestamptz not null default now()
);
alter table public.correus_rebotats enable row level security;
grant select, delete on public.correus_rebotats to authenticated;
drop policy if exists correus_rebotats_select on public.correus_rebotats;
create policy correus_rebotats_select on public.correus_rebotats for select to authenticated
  using (public.is_coord() or public.is_recepcio());
drop policy if exists correus_rebotats_delete on public.correus_rebotats;
create policy correus_rebotats_delete on public.correus_rebotats for delete to authenticated
  using (public.is_coord() or public.is_recepcio());

-- Quan «Comprovar l'entrega» troba un correu rebotat o bloquejat, l'apunta ací.
create or replace function public.apunta_rebot() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estat in ('bounced', 'suppressed') and coalesce(new.destinatari, '') <> '' then
    insert into public.correus_rebotats (email, motiu)
    values (lower(trim(new.destinatari)), case new.estat when 'bounced' then 'El correu ha rebotat' else 'Resend el bloqueja per rebots anteriors' end)
    on conflict (email) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists correus_enviats_rebot on public.correus_enviats;
create trigger correus_enviats_rebot after insert or update of estat on public.correus_enviats
  for each row execute function public.apunta_rebot();
