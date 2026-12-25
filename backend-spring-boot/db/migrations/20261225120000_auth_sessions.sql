-- Server-issued sessions, admin list and redemption log. Additive: nothing existing changes.

create table if not exists public.auth_tokens (
  token_hash text primary key,
  kind text not null check (kind in ('session', 'email_proof')),
  user_id text,
  email text not null,
  role text not null check (role in ('CUSTOMER', 'ADMIN', 'NONE')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists auth_tokens_email_idx on public.auth_tokens (lower(email));
create index if not exists auth_tokens_expires_idx on public.auth_tokens (expires_at);

-- "enabled" turns true once the owner sets a password through a code sent to this address.
create table if not exists public.admin_accounts (
  email text primary key,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_redemptions (
  user_id text not null,
  code text not null,
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, code)
);

alter table public.auth_tokens enable row level security;
alter table public.admin_accounts enable row level security;
alter table public.wallet_redemptions enable row level security;
revoke all on public.auth_tokens, public.admin_accounts, public.wallet_redemptions from anon, authenticated;

-- Helpers for row level security. The "private" schema is not served by the REST API.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.session_user_id() returns text
language sql stable security definer set search_path = '' as $$
  select t.user_id
  from public.auth_tokens t
  where t.kind = 'session'
    and t.expires_at > now()
    and t.token_hash = encode(sha256(convert_to(
          nullif(current_setting('request.headers', true), '')::json ->> 'x-reevibes-token', 'UTF8')), 'hex')
    and not exists (
      select 1 from public.customer_accounts c
      where c.id = t.user_id and lower(c.status) = 'suspended')
$$;

create or replace function private.session_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.auth_tokens t
    where t.kind = 'session'
      and t.role = 'ADMIN'
      and t.expires_at > now()
      and t.token_hash = encode(sha256(convert_to(
            nullif(current_setting('request.headers', true), '')::json ->> 'x-reevibes-token', 'UTF8')), 'hex'))
$$;

revoke all on function private.session_user_id(), private.session_is_admin() from public;
grant execute on function private.session_user_id(), private.session_is_admin() to anon, authenticated;
