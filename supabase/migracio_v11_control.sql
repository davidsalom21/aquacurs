-- v11: perfil «Control general» (mateixos permisos que coordinació, grup a banda a l'entrada i als missatges)
alter table public.profiles drop constraint profiles_rol_check;
alter table public.profiles add constraint profiles_rol_check check (rol = any (array['monitor','coord_nat','coord_gen','recepcio','control']));
create or replace function public.is_coord() returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select rol in ('coord_nat', 'coord_gen', 'control') from public.profiles where id = auth.uid() and actiu), false)
$$;
-- (després de publicar) update public.profiles set rol = 'control' where nom = 'Control general';
