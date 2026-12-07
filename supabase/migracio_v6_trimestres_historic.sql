-- ============================================================
-- AquaCurs · Migració v6: trimestres i històric d'alumnes
--  1) Les avaluacions es guarden per trimestre (1, 2, 3). Les que ja hi ha passen a ser del 1r.
--  2) Configuració: trimestre actiu (el tria coordinació).
--  3) Històric: foto de cada alumne en tancar la temporada (grup, nivell, monitor, resultat).
--     Es conserva encara que l'alumne s'esborre després.
-- No esborra cap dada.
-- ============================================================

-- 1) Trimestre a les avaluacions
alter table public.evaluations add column if not exists trimestre smallint not null default 1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'evaluations_trimestre_chk') then
    alter table public.evaluations add constraint evaluations_trimestre_chk check (trimestre in (1, 2, 3));
  end if;
end $$;
alter table public.evaluations drop constraint if exists evaluations_pkey;
alter table public.evaluations add constraint evaluations_pkey primary key (season, trimestre, student_id);

-- 2) Configuració general
create table if not exists public.configuracio (
  clau text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.configuracio enable row level security;
drop policy if exists configuracio_select on public.configuracio;
create policy configuracio_select on public.configuracio for select to authenticated using (true);
drop policy if exists configuracio_write on public.configuracio;
create policy configuracio_write on public.configuracio for all to authenticated using (public.is_coord()) with check (public.is_coord());
grant select, insert, update on public.configuracio to authenticated;
insert into public.configuracio (clau, valor) values ('trimestre_actiu', '1') on conflict (clau) do nothing;

-- 3) Històric per temporades
create table if not exists public.historial_temporades (
  season text not null,
  student_id integer not null,
  grup_id integer not null,
  nom text not null,
  nivell text,
  dia text,
  hora text,
  monitors text[] not null default '{}',
  dies text[],
  segon_grup boolean not null default false,
  resultat text,
  diploma jsonb,          -- últim diploma de la temporada (normalment el del 3r trimestre), per a tornar-lo a veure en PDF
  enviaments jsonb,       -- { "1": {sent_at, sent_to}, "2": …, "3": … }
  created_at timestamptz not null default now(),
  primary key (season, student_id, grup_id)
);
alter table public.historial_temporades enable row level security;
drop policy if exists historial_temporades_select on public.historial_temporades;
create policy historial_temporades_select on public.historial_temporades for select to authenticated using (public.is_gestio());
grant select on public.historial_temporades to authenticated;

-- Tancar la temporada:
--  · guarda la foto de tots els alumnes actuals (grup, nivell, monitors, resultat i diploma final)
--  · guarda quan i a qui s'han enviat els diplomes de cada trimestre
--  · si esborrar = true, esborra les notes de la temporada (1r, 2n i 3r trimestre) i torna al 1r trimestre
-- Es pot repetir: actualitza la foto.
drop function if exists public.tancar_temporada(text, jsonb);
create or replace function public.tancar_temporada(p_season text, resultats jsonb default '{}'::jsonb, diplomes jsonb default '{}'::jsonb, esborrar boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_coord() then raise exception 'Només coordinació pot tancar la temporada'; end if;
  insert into public.historial_temporades (season, student_id, grup_id, nom, nivell, dia, hora, monitors, dies, segon_grup, resultat, diploma, enviaments)
  select p_season, s.id, g.id, s.nom, g.nivell, g.dia, g.hora,
         coalesce(nullif(g.monitors, '{}'), case when g.monitor is null then '{}'::text[] else array[g.monitor] end),
         s.dies, false, resultats ->> s.id::text, diplomes -> s.id::text,
         (select jsonb_object_agg(e.trimestre::text, jsonb_build_object('sent_at', e.sent_at, 'sent_to', e.sent_to, 'monitor', e.monitor))
            from public.evaluations e where e.season = p_season and e.student_id = s.id and e.sent_at is not null)
    from public.students s join public.groups g on g.id = s.grup_id
  union all
  select p_season, s.id, g.id, s.nom, g.nivell, g.dia, g.hora,
         coalesce(nullif(g.monitors, '{}'), case when g.monitor is null then '{}'::text[] else array[g.monitor] end),
         e.dies, true, null, null, null
    from public.inscripcions_extra e join public.students s on s.id = e.student_id join public.groups g on g.id = e.grup_id
  on conflict (season, student_id, grup_id) do update
    set nom = excluded.nom, nivell = excluded.nivell, dia = excluded.dia, hora = excluded.hora,
        monitors = excluded.monitors, dies = excluded.dies, segon_grup = excluded.segon_grup,
        resultat = coalesce(excluded.resultat, public.historial_temporades.resultat),
        diploma = coalesce(excluded.diploma, public.historial_temporades.diploma),
        enviaments = coalesce(excluded.enviaments, public.historial_temporades.enviaments),
        created_at = now();
  get diagnostics n = row_count;
  if esborrar then
    delete from public.evaluations where season = p_season;
    insert into public.configuracio (clau, valor) values ('trimestre_actiu', '1')
      on conflict (clau) do update set valor = '1', updated_at = now();
  end if;
  return n;
end $$;
revoke execute on function public.tancar_temporada(text, jsonb, jsonb, boolean) from public;
grant execute on function public.tancar_temporada(text, jsonb, jsonb, boolean) to authenticated;

-- Cerca d'alumnes per a l'històric (actuals i antics)
create or replace function public.cerca_historic(q text)
returns table (student_id integer, nom text, actual boolean)
language sql security definer set search_path = public stable as $$
  with t as (
    select s.id, s.nom, true as actual from public.students s
    union all
    select h.student_id, h.nom, false from public.historial_temporades h
  )
  select id, (array_agg(nom order by actual desc))[1], bool_or(actual)
    from t
   where public.is_gestio()
     and (lower(nom) like '%' || lower(trim(q)) || '%' or id::text = trim(q))
   group by id
   order by 2
   limit 40;
$$;
revoke execute on function public.cerca_historic(text) from public;
grant execute on function public.cerca_historic(text) to authenticated;

-- Fitxa d'històric d'un alumne (sense notes: només grups, monitors, canvis i diplomes)
create or replace function public.historic_alumne(sid integer)
returns jsonb language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_gestio() then raise exception 'No tens permís'; end if;
  return jsonb_build_object(
    'temporades', coalesce((select jsonb_agg(to_jsonb(h) order by h.season desc, h.segon_grup) from public.historial_temporades h where h.student_id = sid), '[]'::jsonb),
    'canvis', coalesce((select jsonb_agg(jsonb_build_object(
        'at', c.at, 'per', c.per, 'de_grup', c.de_grup, 'a_grup', c.a_grup, 'de_dies', c.de_dies, 'a_dies', c.a_dies,
        'de_nivell', gd.nivell, 'de_dia', gd.dia, 'de_hora', gd.hora,
        'a_nivell', ga.nivell, 'a_dia', ga.dia, 'a_hora', ga.hora) order by c.at)
      from public.historial_grups c left join public.groups gd on gd.id = c.de_grup left join public.groups ga on ga.id = c.a_grup
      where c.student_id = sid), '[]'::jsonb),
    'diplomes', coalesce((select jsonb_agg(jsonb_build_object(
        'season', e.season, 'trimestre', e.trimestre, 'monitor', e.monitor, 'ready_at', e.ready_at,
        'sent_at', e.sent_at, 'sent_to', e.sent_to, 'override', e.override) order by e.season desc, e.trimestre)
      from public.evaluations e where e.student_id = sid), '[]'::jsonb)
  );
end $$;
revoke execute on function public.historic_alumne(integer) from public;
grant execute on function public.historic_alumne(integer) to authenticated;
