-- v10: entrar amb Face ID / empremta (claus d'accés WebAuthn). Només afegeix taules.
create table if not exists public.passkeys (
  id text primary key,                         -- identificador de la credencial (base64url)
  user_id uuid not null references auth.users(id) on delete cascade,
  public_key text not null,                    -- clau pública (base64url)
  counter bigint not null default 0,
  transports text[],
  dispositiu text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists passkeys_user on public.passkeys (user_id);
alter table public.passkeys enable row level security;
drop policy if exists passkeys_select on public.passkeys;
create policy passkeys_select on public.passkeys for select to authenticated using (user_id = auth.uid());
drop policy if exists passkeys_delete on public.passkeys;
create policy passkeys_delete on public.passkeys for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.passkeys to authenticated;
grant select, insert, update, delete on public.passkeys to service_role;

-- Reptes d'un sol ús (caduquen als 5 minuts). Només el servidor hi accedeix.
create table if not exists public.passkey_reptes (
  id uuid primary key default gen_random_uuid(),
  repte text not null,
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.passkey_reptes enable row level security;
grant select, insert, update, delete on public.passkey_reptes to service_role;
