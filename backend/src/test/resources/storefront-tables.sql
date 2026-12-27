-- Tables the storefront owns in Supabase and that have no JPA entity here.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create table customer_accounts (id text primary key, email text not null, first_name text, last_name text, phone text, country text, dob text, gender text,
  wallet_balance numeric default 0, status text, roles text, cart jsonb, wishlist jsonb, orders jsonb, notifications jsonb,
  last_login timestamptz, created_at timestamptz default now(), updated_at timestamptz default now());
create table wallet_gift_cards (id varchar primary key, code varchar not null, amount numeric not null,
  usage_type varchar, usage_limit int, used_count int default 0, validity_type varchar, expiry_date varchar,
  status varchar, created_at timestamptz default now(), updated_at timestamptz default now(), redeemed_users text);
create table user_addresses (id text primary key, user_id text not null, address_data jsonb);
create table user_cart_items (id text primary key, user_id text not null, product_id text);
create table user_wishlists (id text primary key, user_id text not null, product_id text);
create table razorpay_webhook_events (id text primary key, event_id text, event_type text, entity_id text, amount numeric,
  currency text, status text, customer_email text, customer_contact text, error_code text, error_description text,
  payload_json jsonb, signature_valid boolean, created_at timestamptz default now());
create table shop_overview_metrics (id text primary key);
-- Added in Supabase; the backend does not map it.
alter table admin_product_catalog add column if not exists slug text;
alter table shop_coupons add column if not exists updated_at timestamptz default now();
