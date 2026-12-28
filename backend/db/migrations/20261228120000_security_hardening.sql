-- Admin rights are checked on every request, an admin log, drafts and switched-off coupons kept private,
-- and a database user for the server that can only read and write rows.

-- 1. Removing someone from admin_accounts, or switching them off, ends their admin session at once.
create or replace function private.session_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.auth_tokens t
    join public.admin_accounts a on lower(a.email) = lower(t.email) and a.enabled
    where t.kind = 'session'
      and t.role = 'ADMIN'
      and t.expires_at > now()
      and t.token_hash = encode(sha256(convert_to(
            nullif(current_setting('request.headers', true), '')::json ->> 'x-reevibes-token', 'UTF8')), 'hex'))
$$;

-- 2. Shoppers see the published homepage and working coupons; admins see everything through admin_all.
drop policy if exists public_read on public.homepage_layout;
create policy public_read on public.homepage_layout for select to anon, authenticated using (id = 'published');
drop policy if exists public_read on public.shop_coupons;
create policy public_read on public.shop_coupons for select to anon, authenticated using (active);

-- 3. What admins do. Read it in the Supabase dashboard: select * from private.admin_log order by id desc;
create table if not exists private.admin_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  admin_email text,
  action text not null,
  target text,
  status integer,
  address text
);
create index if not exists admin_log_created on private.admin_log (created_at);
revoke all on private.admin_log from public, anon, authenticated;

create or replace function private.log_admin_edit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  row_now jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  token text := nullif(current_setting('request.headers', true), '')::json ->> 'x-reevibes-token';
  admin text;
begin
  if token is null then
    return null;
  end if;
  select t.email into admin
  from public.auth_tokens t
  where t.kind = 'session' and t.role = 'ADMIN' and t.expires_at > now()
    and t.token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex');
  if admin is not null then
    insert into private.admin_log (admin_email, action, target)
    values (admin, tg_op, tg_table_name || ' ' || coalesce(row_now ->> 'id', row_now ->> 'code', ''));
  end if;
  return null;
end $$;
revoke all on function private.log_admin_edit() from public, anon, authenticated;

do $$
declare
  watched text;
begin
  foreach watched in array array['admin_product_catalog', 'product_buckets', 'homepage_layout', 'shop_coupons',
      'wallet_gift_cards', 'customer_accounts', 'shop_orders', 'return_requests', 'product_reviews',
      'shop_notifications'] loop
    execute format('drop trigger if exists log_admin_edit on public.%I', watched);
    execute format('create trigger log_admin_edit after insert or update or delete on public.%I '
                   'for each row execute function private.log_admin_edit()', watched);
  end loop;
end $$;

-- 4. Nobody needs to call Supabase's own helper from outside.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 5. The server's own database user: it reads and writes the shop's rows, but cannot change tables, users
--    or anything else in Supabase. It cannot sign in until its owner gives it a password:
--    alter role reevibes_server login password '...';
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'reevibes_server') then
    create role reevibes_server nologin;
  end if;
end $$;
revoke create on schema public from public;
grant usage on schema public, private to reevibes_server;
grant select, insert, update, delete on all tables in schema public, private to reevibes_server;
grant usage, select on all sequences in schema public, private to reevibes_server;
grant execute on all functions in schema private to reevibes_server;
alter default privileges in schema public, private grant select, insert, update, delete on tables to reevibes_server;
alter default privileges in schema public, private grant usage, select on sequences to reevibes_server;

-- Row level security also applies to this user, so every table needs a rule that lets it through.
-- A later migration that adds a table must add its server_all rule too.
do $$
declare
  shop_table record;
begin
  for shop_table in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname in ('public', 'private')
  loop
    execute format('alter table %I.%I enable row level security', shop_table.nspname, shop_table.relname);
    execute format('drop policy if exists server_all on %I.%I', shop_table.nspname, shop_table.relname);
    execute format('create policy server_all on %I.%I for all to reevibes_server using (true) with check (true)',
                   shop_table.nspname, shop_table.relname);
  end loop;
end $$;
