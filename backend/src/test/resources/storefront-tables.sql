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
-- The layout of the live database, which differs from what Hibernate or DatabaseInitializer would create.
drop table if exists vendors, vendor_products;
create table vendors (id varchar(50) primary key, active boolean, company_name varchar(100) not null, contact_person varchar(100),
  email varchar(100), logo_url varchar(255), phone varchar(20), revenue numeric(12,2));
create table vendor_products (id varchar(50) primary key, brand varchar(100), category text, collections text, description text,
  discount numeric(5,2), display_order int, external_id varchar(50), fabric text, gender varchar(20), in_catalog boolean,
  is_featured boolean, is_new_arrival boolean, is_recommended boolean, is_trending boolean, last_sync timestamp, material text,
  name text not null, price numeric(10,2) not null, seo_description text, seo_keywords text, seo_title text, sku varchar(100),
  status varchar(20) not null, tag text, tags varchar(255), type varchar(50), vendor_id varchar(50) not null,
  visibility varchar(20) not null, full_json text, images_json text, sizes_json text, tags_json text, stock_per_size_json text,
  product_sections_json text, original_price varchar(50), color text, overview_title text, product_info text,
  custom_rating double precision, custom_review_count int, image text, house text, details text, in_stock boolean default true,
  is_new boolean default false, is_best_seller boolean default false, rating double precision default 5.0,
  review_count int default 0, stock_quantity int default 100, slug text);
