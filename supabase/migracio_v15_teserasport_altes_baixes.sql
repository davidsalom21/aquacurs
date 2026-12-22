-- Connexió amb TeseraSport, fases 2 i 3 (aplicat a Supabase)
-- TeseraSport envia l'estat de cada alumne (grups i dies) i AquaCurs el posa al seu grup.
-- AquaCurs torna els avisos de baixa dels monitors i els canvis de grup de coordinació.

-- L'historial de grups apunta qui ha fet el canvi també quan ve de TeseraSport
create or replace function public.log_canvi_grup()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if (old.grup_id is distinct from new.grup_id) or (old.dies is distinct from new.dies) then
    insert into public.historial_grups (student_id, de_grup, a_grup, de_dies, a_dies, per)
    values (new.id, old.grup_id, new.grup_id, old.dies, new.dies,
            coalesce(nullif(current_setting('aquacurs.per', true), ''), public.my_name()));
  end if;
  return new;
end $$;

create or replace function public.nom_normal(t text) returns text language sql immutable as $$
  select btrim(regexp_replace(lower(translate(coalesce(t, ''), 'ÀÁÈÉÍÏÒÓÚÜÑÇàáèéíïòóúüñç', 'AAEEIIOOUUNCaaeeiioouunc')), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function public.clau_teserasport_ok(p_clau text) returns boolean
language sql stable security definer set search_path to 'public', 'extensions' as $$
  select p_clau is not null and exists (select 1 from public.integracio_claus c
    where c.nom = 'teserasport' and c.hash = encode(extensions.digest(p_clau, 'sha256'), 'hex'))
$$;
revoke all on function public.clau_teserasport_ok(text) from public, anon, authenticated;

-- p_alumnes: [{ref, codusu|null, nom, naixement, email, grups:[{codi, dies:[dl..]|null}]}]
-- Grups buits = baixa. Codis que AquaCurs no té (adults, aquagym…) s'ignoren.
create or replace function public.teserasport_sincronitzar(p_clau text, p_alumnes jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a jsonb; s students; gr jsonb; gs jsonb; sid int; g1 groups; gx groups; res jsonb := '[]'; ign jsonb; n int;
begin
  if not public.clau_teserasport_ok(p_clau) then raise exception 'Clau no vàlida'; end if;
  perform set_config('aquacurs.per', 'TeseraSport', true);
  for a in select * from jsonb_array_elements(p_alumnes) loop
    begin
      s := null; sid := nullif(a->>'codusu', '')::int;
      if sid is not null then select * into s from students where id = sid; end if;
      if s.id is null and sid is null then
        -- Sense codi: si ja està a AquaCurs amb el mateix nom i data, és el mateix alumne
        select count(*) into n from students x where x.naixement = (a->>'naixement')::date and public.nom_normal(x.nom) = public.nom_normal(a->>'nom');
        if n = 1 then select * into s from students x where x.naixement = (a->>'naixement')::date and public.nom_normal(x.nom) = public.nom_normal(a->>'nom'); end if;
      end if;

      -- Grups que existeixen a AquaCurs
      gs := '[]'; ign := '[]';
      for gr in select * from jsonb_array_elements(coalesce(a->'grups', '[]')) loop
        select * into gx from groups where codi = gr->>'codi';
        if gx.id is null then ign := ign || to_jsonb(gr->>'codi');
        else gs := gs || jsonb_build_object('id', gx.id, 'dies', gr->'dies'); end if;
      end loop;

      if jsonb_array_length(gs) = 0 then
        if s.id is not null and jsonb_array_length(coalesce(a->'grups', '[]')) = 0 then
          -- Baixa: no ocupa plaça (si un monitor ja havia avisat, es queda el seu avís)
          if s.baixa is null or coalesce((s.baixa->>'dubte')::boolean, false) then
            update students set baixa = jsonb_build_object('at', now(), 'per', 'TeseraSport', 'motiu', 'Baixa a TeseraSport', 'teserasport', true)
             where id = s.id;
          end if;
          delete from inscripcions_extra where student_id = s.id;
          res := res || jsonb_build_object('ref', a->>'ref', 'codusu', s.id, 'accio', 'baixa');
        else
          res := res || jsonb_build_object('ref', a->>'ref', 'codusu', s.id, 'accio', 'res', 'ignorats', ign);
        end if;
        continue;
      end if;

      select * into g1 from groups where id = (gs->0->>'id')::int;
      if s.id is null then
        insert into students (id, nom, email, naixement, grup_id, dies)
        values (coalesce(sid, nextval('student_manual_seq')), a->>'nom', coalesce(a->>'email', ''), (a->>'naixement')::date, g1.id,
                case when jsonb_typeof(gs->0->'dies') = 'array' then array(select jsonb_array_elements_text(gs->0->'dies')) end)
        returning * into s;
      else
        update students set grup_id = g1.id,
               dies = case when jsonb_typeof(gs->0->'dies') = 'array' then array(select jsonb_array_elements_text(gs->0->'dies')) end,
               nom = coalesce(nullif(a->>'nom', ''), nom), naixement = coalesce((a->>'naixement')::date, naixement),
               email = coalesce(nullif(a->>'email', ''), email),
               baixa = case when coalesce((baixa->>'teserasport')::boolean, false) then null else baixa end
         where id = s.id returning * into s;
      end if;
      -- Segons grups
      delete from inscripcions_extra where student_id = s.id;
      insert into inscripcions_extra (student_id, grup_id, dies)
        select s.id, (x->>'id')::int, case when jsonb_typeof(x->'dies') = 'array' then array(select jsonb_array_elements_text(x->'dies')) end
          from jsonb_array_elements(gs) with ordinality t(x, o) where o > 1;
      res := res || jsonb_build_object('ref', a->>'ref', 'codusu', s.id, 'accio', 'alta', 'ignorats', ign);
    exception when others then
      res := res || jsonb_build_object('ref', a->>'ref', 'error', sqlerrm);
    end;
  end loop;
  return res;
end $$;
revoke all on function public.teserasport_sincronitzar(text, jsonb) from public;
grant execute on function public.teserasport_sincronitzar(text, jsonb) to anon, authenticated;

-- Avisos per a recepció de TeseraSport: baixes avisades pels monitors (estat actual)
-- i canvis de grup fets a AquaCurs des de p_des (no els que ha fet TeseraSport)
create or replace function public.avisos_per_teserasport(p_clau text, p_des timestamptz)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.clau_teserasport_ok(p_clau) then raise exception 'Clau no vàlida'; end if;
  return jsonb_build_object(
    'baixes', coalesce((select jsonb_agg(jsonb_build_object('codusu', s.id, 'nom', s.nom, 'codi', g.codi, 'baixa', s.baixa))
                 from students s left join groups g on g.id = s.grup_id
                where s.baixa is not null and not coalesce((s.baixa->>'teserasport')::boolean, false)), '[]'),
    'canvis', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'codusu', h.student_id, 'nom', s.nom,
                   'de_codi', gd.codi, 'a_codi', ga.codi, 'de_dies', h.de_dies, 'a_dies', h.a_dies, 'per', h.per, 'at', h.at) order by h.at)
                 from historial_grups h join students s on s.id = h.student_id
                 left join groups gd on gd.id = h.de_grup left join groups ga on ga.id = h.a_grup
                where h.at > coalesce(p_des, now() - interval '7 days') and coalesce(h.per, '') <> 'TeseraSport'), '[]'));
end $$;
revoke all on function public.avisos_per_teserasport(text, timestamptz) from public;
grant execute on function public.avisos_per_teserasport(text, timestamptz) to anon, authenticated;

-- v15b: students.teserasport marca els alumnes que gestiona TeseraSport (els posa teserasport_sincronitzar).
-- ocupacion_grupos ja no els compta (TeseraSport els compta amb les seues inscripcions) i torna també els grups a 0.
-- v15c: si TeseraSport diu "pendents" > 0 (cursos que encara no han començat), uns grups buits no són una baixa.
