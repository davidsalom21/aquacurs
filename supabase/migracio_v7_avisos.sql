-- ============================================================
-- AquaCurs · Migració v7: avisos a les famílies
--  1) Registre de tots els correus enviats (diplomes i avisos), per a:
--       · saber quants se n'han enviat hui (pla gratuït de Resend: 100 al dia)
--       · veure a qui s'ha avisat i quan
--  2) Configuració: límit diari de correus i adreça on arriben les respostes
--  3) Faltes seguides: alumnes que no han vingut a les últimes N classes en què s'ha passat llista
-- No esborra cap dada.
-- ============================================================

create table if not exists public.correus_enviats (
  id bigserial primary key,
  at timestamptz not null default now(),
  tipus text not null check (tipus in ('diploma', 'avis')),
  student_id integer,
  destinatari text not null,
  assumpte text,
  per text
);
create index if not exists correus_enviats_at on public.correus_enviats (at);
create index if not exists correus_enviats_student on public.correus_enviats (student_id, at desc);
alter table public.correus_enviats enable row level security;
drop policy if exists correus_enviats_select on public.correus_enviats;
create policy correus_enviats_select on public.correus_enviats for select to authenticated using (public.is_coord());
grant select on public.correus_enviats to authenticated;

insert into public.configuracio (clau, valor) values ('limit_correus_dia', '100') on conflict (clau) do nothing;
insert into public.configuracio (clau, valor) values ('email_resposta', '""') on conflict (clau) do nothing;

-- Correus enviats hui (el dia de Resend comença a les 00:00 UTC) i límit configurat
create or replace function public.correus_avui()
returns jsonb language sql security definer set search_path = public stable as $$
  select case when public.is_coord() then jsonb_build_object(
    'enviats', (select count(*) from public.correus_enviats where at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
    'limit', coalesce((select (valor #>> '{}')::int from public.configuracio where clau = 'limit_correus_dia'), 100)
  ) else null end;
$$;
revoke execute on function public.correus_avui() from public;
grant execute on function public.correus_avui() to authenticated;

-- Faltes seguides: per a cada alumne, quantes classes seguides (de les més recents cap arrere)
-- no ha vingut. Només compten les classes en què el monitor ha passat llista.
create or replace function public.faltes_seguides(minim integer default 5)
returns table (student_id integer, faltes integer, des_de date, ultima_vinguda date)
language sql security definer set search_path = public stable as $$
  with r as (
    select a.student_id, a.data, a.present,
           row_number() over (partition by a.student_id order by a.data desc, a.grup_id) as rn
      from public.assistencia a
     where public.is_coord()
  ),
  p as (
    select student_id,
           min(rn) filter (where present) as primer_present,
           max(rn) as total
      from r group by student_id
  )
  select r.student_id,
         (coalesce(p.primer_present - 1, p.total))::int as faltes,
         min(r.data) as des_de,
         (select max(x.data) from public.assistencia x where x.student_id = r.student_id and x.present) as ultima_vinguda
    from r join p using (student_id)
   where r.rn <= coalesce(p.primer_present - 1, p.total)
   group by r.student_id, p.primer_present, p.total
  having coalesce(p.primer_present - 1, p.total) >= minim;
$$;
revoke execute on function public.faltes_seguides(integer) from public;
grant execute on function public.faltes_seguides(integer) to authenticated;
