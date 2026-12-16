-- 0028 personal API keys, used by the Claude plugin (the /api/mcp connector) and any other tool a customer connects.
--
-- A key belongs to one person and can see exactly what that person can see: every request re-checks their role on the project with
-- project_role_for() (migration 0011), so removing someone from an organisation also cuts off their keys. Only a SHA-256 hash of the key is
-- stored; the key itself is shown once when it is made. Keys are created and revoked only through the server (app/api/keys), never by the
-- browser directly, so the browser can read its own keys' labels but not their hashes. Additive and re-runnable; never edit once applied.

create table if not exists public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  prefix       text not null check (prefix ~ '^crk_[A-Za-z0-9_-]{4,12}$'),   -- the first characters, so a person can tell keys apart
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  scope        text not null default 'read' check (scope in ('read', 'crawl')), -- 'crawl' may also start a refresh (spends a run)
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
create index if not exists api_keys_user_idx on public.api_keys (user_id);
alter table public.api_keys enable row level security;

drop policy if exists own_api_keys_read on public.api_keys;
create policy own_api_keys_read on public.api_keys for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.api_keys from public, anon, authenticated;
grant select (id, name, prefix, scope, created_at, last_used_at, revoked_at) on public.api_keys to authenticated; -- never key_hash
grant all on public.api_keys to service_role;
