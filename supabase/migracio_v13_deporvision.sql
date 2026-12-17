-- v13 · Connexió amb DeporVision i TeseraSport (ja aplicada a Supabase el 17/12/2026)

-- 1) Recomptes per grup i dia per a TeseraSport (sense dades personals).
--    Un alumne sense dies va tots els dies del grup; els d'un sol dia i els segons grups compten el seu dia.
--    Igual que l'app: un alumne amb avís de baixa no ocupa plaça (el «Baixa?» en dubte, sí).
create or replace function public.ocupacion_grupos()
returns table(codi text, dia text, alumnos int)
language sql stable security definer set search_path = public as $$
  with vivos as (
    select * from students s where s.baixa is null or coalesce((s.baixa->>'dubte')::boolean, false)
  ), base as (
    select g.codi, d as dia
      from vivos s join groups g on g.id = s.grup_id
      cross join lateral unnest(coalesce(nullif(s.dies, '{}'), g.dies_setmana)) d
    union all
    select g.codi, d
      from inscripcions_extra e join groups g on g.id = e.grup_id
      join vivos s on s.id = e.student_id
      cross join lateral unnest(coalesce(nullif(e.dies, '{}'), g.dies_setmana)) d
  )
  select codi, dia, count(*)::int from base group by codi, dia;
$$;
revoke all on function public.ocupacion_grupos() from public;
grant execute on function public.ocupacion_grupos() to anon, authenticated;

-- 2) El número d'alumne és el codi d'usuari de DeporVision (CODUSU). Un alumne donat d'alta a mà
--    (900001+) es pot vincular després al seu codi sense perdre notes, assistència ni historial.
alter table public.assistencia drop constraint assistencia_student_id_fkey,
  add constraint assistencia_student_id_fkey foreign key (student_id) references public.students(id) on delete cascade on update cascade;
alter table public.evaluations drop constraint evaluations_student_id_fkey,
  add constraint evaluations_student_id_fkey foreign key (student_id) references public.students(id) on delete cascade on update cascade;
alter table public.inscripcions_extra drop constraint inscripcions_extra_student_id_fkey,
  add constraint inscripcions_extra_student_id_fkey foreign key (student_id) references public.students(id) on delete cascade on update cascade;
alter table public.historial_grups drop constraint historial_grups_student_id_fkey,
  add constraint historial_grups_student_id_fkey foreign key (student_id) references public.students(id) on delete cascade on update cascade;

create or replace function public.vincular_codusu(manual_id integer, codusu integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coord() then raise exception 'Només coordinació pot vincular alumnes'; end if;
  if manual_id < 900000 then raise exception 'Este alumne ja té codi de DeporVision'; end if;
  if exists (select 1 from public.students where id = codusu) then raise exception 'Ja hi ha un alumne amb el codi %', codusu; end if;
  update public.students set id = codusu, updated_at = now() where id = manual_id;
  if not found then raise exception 'Alumne no trobat'; end if;
  update public.historial_temporades set student_id = codusu where student_id = manual_id;
  update public.correus_enviats set student_id = codusu where student_id = manual_id;
end $$;
revoke all on function public.vincular_codusu(integer, integer) from public, anon;
grant execute on function public.vincular_codusu(integer, integer) to authenticated;

-- 3) A configuracio: dv_codis_manuals (números d'activitat assignats a mà), dv_ignorats (diferències
--    que coordinació no vol tornar a veure) i dv_ultima_importacio.
