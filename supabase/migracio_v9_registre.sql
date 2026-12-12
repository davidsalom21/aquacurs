-- ============================================================
-- AquaCurs · Migració v9: registre d'enviaments per a coordinació
--  · enviaments: una fila per enviament (un avís, un avís general o una tanda de diplomes),
--    amb l'assumpte, el missatge, qui l'ha enviat i a quantes famílies.
--  · correus_enviats: cada correu queda lligat al seu enviament i guarda l'id de Resend
--    i l'estat d'entrega (lliurat, rebotat…).
-- No esborra cap dada.
-- ============================================================
create table if not exists public.enviaments (
  id bigserial primary key,
  at timestamptz not null default now(),
  tipus text not null check (tipus in ('diploma', 'avis', 'avis_general')),
  assumpte text,
  missatge text,
  per text,
  n integer not null default 0,
  resposta boolean,
  lot text unique
);
create index if not exists enviaments_at on public.enviaments (at desc);
alter table public.enviaments enable row level security;
drop policy if exists enviaments_select on public.enviaments;
create policy enviaments_select on public.enviaments for select to authenticated using (public.is_coord());
grant select on public.enviaments to authenticated;
grant select, insert, update, delete on public.enviaments to service_role;
grant usage, select on sequence public.enviaments_id_seq to service_role;

alter table public.correus_enviats add column if not exists enviament_id bigint references public.enviaments(id) on delete set null;
alter table public.correus_enviats add column if not exists resend_id text;
alter table public.correus_enviats add column if not exists estat text;
create index if not exists correus_enviats_enviament on public.correus_enviats (enviament_id);

-- Els correus que ja hi havia: s'agrupen en enviaments pel tipus, l'assumpte, qui i el minut
do $$
declare r record; eid bigint;
begin
  for r in
    select tipus, assumpte, per, date_trunc('minute', at) m, min(at) at0, count(*) n
      from public.correus_enviats where enviament_id is null
     group by 1, 2, 3, 4
  loop
    insert into public.enviaments (at, tipus, assumpte, per, n) values (r.at0, r.tipus, r.assumpte, r.per, r.n) returning id into eid;
    update public.correus_enviats set enviament_id = eid
     where enviament_id is null and tipus = r.tipus and assumpte is not distinct from r.assumpte
       and per is not distinct from r.per and date_trunc('minute', at) = r.m;
  end loop;
end $$;
