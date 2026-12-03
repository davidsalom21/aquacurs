-- ============================================================
-- AquaCurs · Migració v5: esborrar missatges i números de grup
-- Copia aquest fitxer a Supabase → SQL Editor → New query → Run. No esborra res de qui no ho demana.
--  1) Cada persona pot esborrar els missatges que vulga de la seua safata (rebuts o enviats).
--     Només desapareixen per a ella: els altres el continuen veient fins que l'esborren.
--     Quan ja l'ha esborrat tothom (remitent i destinataris), s'elimina de la base de dades.
--  2) Número de grup de Deporvision per a cada dia solt (els grups d'un sol dia que l'app
--     ajunta amb el grup de dos dies). El número principal del grup és el seu id.
-- ============================================================
alter table public.missatges_destinataris add column if not exists esborrat_at timestamptz;
alter table public.missatges add column if not exists esborrat_remitent_at timestamptz;

create or replace function public.esborrar_missatges(ids bigint[])
returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; k integer;
begin
  if auth.uid() is null then raise exception 'Has d''entrar amb el teu compte'; end if;
  update public.missatges_destinataris set esborrat_at = coalesce(esborrat_at, now())
   where user_id = auth.uid() and missatge_id = any (ids);
  get diagnostics k = row_count; n := n + k;
  update public.missatges set esborrat_remitent_at = coalesce(esborrat_remitent_at, now())
   where de = auth.uid() and id = any (ids);
  get diagnostics k = row_count; n := n + k;
  -- Neteja: els que ja no veu ningú
  delete from public.missatges m
   where m.id = any (ids) and m.esborrat_remitent_at is not null
     and not exists (select 1 from public.missatges_destinataris d where d.missatge_id = m.id and d.esborrat_at is null);
  return n;
end $$;
revoke execute on function public.esborrar_missatges(bigint[]) from public;
grant execute on function public.esborrar_missatges(bigint[]) to authenticated;

alter table public.groups add column if not exists numeros_dia jsonb not null default '{}'::jsonb;
update public.groups set numeros_dia = '{"dl": 6727, "dx": 6728}'::jsonb where id = 6721;
update public.groups set numeros_dia = '{"dl": 6795, "dx": 6796}'::jsonb where id = 6730;
update public.groups set numeros_dia = '{"dm": 6793, "dj": 6782}'::jsonb where id = 6732;
update public.groups set numeros_dia = '{"dl": 6805, "dx": 6806}'::jsonb where id = 6735;
update public.groups set numeros_dia = '{"dm": 6798, "dj": 6799}'::jsonb where id = 6736;
update public.groups set numeros_dia = '{"dm": 6778, "dj": 6777}'::jsonb where id = 6737;
update public.groups set numeros_dia = '{"dl": 6800, "dx": 6801}'::jsonb where id = 6738;
update public.groups set numeros_dia = '{"dl": 6803, "dx": 6804}'::jsonb where id = 6739;
update public.groups set numeros_dia = '{"dm": 6751, "dj": 6752}'::jsonb where id = 6740;
update public.groups set numeros_dia = '{"dm": 7193, "dj": 7194}'::jsonb where id = 6741;
update public.groups set numeros_dia = '{"dl": 6744, "dx": 6745}'::jsonb where id = 6742;
update public.groups set numeros_dia = '{"dj": 6814}'::jsonb where id = 6753;
update public.groups set numeros_dia = '{"dl": 6826, "dx": 6830}'::jsonb where id = 6754;
update public.groups set numeros_dia = '{"dm": 6831, "dj": 6832}'::jsonb where id = 6755;
update public.groups set numeros_dia = '{"dl": 6824, "dx": 6813}'::jsonb where id = 6758;
update public.groups set numeros_dia = '{"dm": 6828, "dj": 6829}'::jsonb where id = 6759;
update public.groups set numeros_dia = '{"dm": 6817, "dj": 6821}'::jsonb where id = 6760;
update public.groups set numeros_dia = '{"dl": 7196, "dx": 7197}'::jsonb where id = 6761;
