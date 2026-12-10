-- ============================================================
-- AquaCurs · Migració v8: avisos generals (Broadcasts de Resend)
-- Els avisos generals queden registrats com a 'avis_general' i NO compten per al límit diari.
-- No esborra cap dada.
-- ============================================================
alter table public.correus_enviats drop constraint if exists correus_enviats_tipus_check;
alter table public.correus_enviats add constraint correus_enviats_tipus_check check (tipus in ('diploma', 'avis', 'avis_general'));

create or replace function public.correus_avui()
returns jsonb language sql security definer set search_path = public stable as $$
  select case when public.is_coord() then jsonb_build_object(
    'enviats', (select count(*) from public.correus_enviats
                 where tipus <> 'avis_general' and at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
    'limit', coalesce((select (valor #>> '{}')::int from public.configuracio where clau = 'limit_correus_dia'), 100)
  ) else null end;
$$;
