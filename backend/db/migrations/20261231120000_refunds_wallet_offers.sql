-- Refund progress on orders, money added to the wallet, cash on delivery per product, quick offers,
-- parcels sent with any courier, and the store's contact details in one place.

-- 1. Products: cash on delivery is off until the owner allows it, and a quick offer is a lower price for the first few customers.
alter table public.admin_product_catalog
  add column if not exists cod_enabled boolean not null default false,
  add column if not exists offer_id text,
  add column if not exists offer_price numeric(12, 2),
  add column if not exists offer_limit integer,
  add column if not exists offer_used integer not null default 0;

-- 2. Orders: where to deliver in separate fields, how it was paid, who carries it and how far a refund is.
alter table public.shop_orders
  add column if not exists ship_to_json text,
  add column if not exists payment_detail text,
  add column if not exists own_courier boolean not null default false,
  add column if not exists tracking_url text,
  add column if not exists refund_status text,
  add column if not exists refund_amount numeric(12, 2),
  add column if not exists refund_to text,
  add column if not exists refund_reference text,
  add column if not exists refund_attempt integer not null default 0,
  add column if not exists refund_problem text,
  add column if not exists refund_started_at timestamp,
  add column if not exists refund_done_at timestamp;
alter table public.shop_orders alter column own_courier set default false, alter column refund_attempt set default 0;
create index if not exists shop_orders_open_refunds on public.shop_orders (refund_started_at)
  where refund_status in ('Pending', 'Processing');

-- 3. Money a customer adds to the wallet through Razorpay. Only the server reads and writes it.
create table if not exists private.wallet_topups (
  razorpay_order_id text primary key,
  user_id text not null references public.customer_accounts (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  razorpay_payment_id text unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists wallet_topups_user on private.wallet_topups (user_id);
revoke all on private.wallet_topups from public, anon, authenticated;

-- 4. Details the owner edits once and every page and the app read.
create table if not exists public.shop_settings (
  id text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
revoke all on public.shop_settings from public, anon, authenticated;
grant select, insert, update on public.shop_settings to anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant select, insert, update on public.shop_settings to authenticated;
  end if;
end $$;

-- Row security is on for both, and the server's own database user needs its rule.
do $$
declare
  place text;
begin
  foreach place in array array['private.wallet_topups', 'public.shop_settings'] loop
    execute format('alter table %s enable row level security', place);
    execute format('drop policy if exists server_all on %s', place);
    execute format('create policy server_all on %s for all to reevibes_server using (true) with check (true)', place);
    execute format('grant select, insert, update, delete on %s to reevibes_server', place);
  end loop;
end $$;
drop policy if exists public_read on public.shop_settings;
create policy public_read on public.shop_settings for select to anon, authenticated using (true);
drop policy if exists admin_all on public.shop_settings;
create policy admin_all on public.shop_settings for all to anon, authenticated
  using ((select private.session_is_admin())) with check ((select private.session_is_admin()));
drop trigger if exists log_admin_edit on public.shop_settings;
create trigger log_admin_edit after insert or update or delete on public.shop_settings
  for each row execute function private.log_admin_edit();

-- What the footer of the published homepage says today.
insert into public.shop_settings (id, value)
select 'contact', jsonb_strip_nulls(jsonb_build_object(
    'email', nullif(trim(layout_json::jsonb #>> '{footer,email}'), ''),
    'phone', nullif(trim(layout_json::jsonb #>> '{footer,phone}'), ''),
    'address', nullif(trim(layout_json::jsonb #>> '{footer,address}'), '')))
from public.homepage_layout where id = 'published'
on conflict (id) do nothing;

-- 5. How many browsers and phones a message really reached, for the admin's list.
alter table public.shop_notifications
  add column if not exists sent_browsers integer,
  add column if not exists sent_phones integer,
  add column if not exists send_failures integer;

-- 6. A quick offer counts as the price of the day, so bags hear about it like any other lower price.
create or replace function private.price_today(product public.admin_product_catalog) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when product.offer_used < coalesce(product.offer_limit, 0)
      and product.offer_price < private.selling_price(product.price, product.original_price, product.discount) then product.offer_price
    else private.selling_price(product.price, product.original_price, product.discount)
  end
$$;
revoke all on function private.price_today(public.admin_product_catalog) from public;
grant execute on function private.price_today(public.admin_product_catalog) to reevibes_server;

create or replace function private.on_product_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  price_now numeric;
  price_before numeric;
  rupees text;
  page text;
  label text;
begin
  -- Set here and not above, so that the exception handler below also covers these lines.
  price_now := private.price_today(new);
  page := '/product/' || coalesce(nullif(new.slug, ''), new.id);
  label := left(coalesce(nullif(new.name, ''), 'A new piece'), 80);
  if not private.is_listed(new.status, new.visibility) then
    delete from public.shop_notifications where item_id = new.id and source = 'auto';
    return null;
  end if;
  rupees := '₹' || trim(to_char(price_now, 'FM999,999,999'));
  if not exists (select 1 from private.announced_items where key = 'product:' || new.id) then
    perform private.announce('product', new.id, 'product:' || new.id, 'New in: ' || label,
      coalesce('Now in the shop for ' || rupees || '.', 'Now in the shop.'), page, new.image,
      '%s new pieces are in', '/categories?tag=New');
    return null;
  end if;
  if tg_op = 'INSERT' then return null; end if;

  price_before := private.price_today(old);
  if price_now > price_before then
    delete from public.shop_notifications where item_id = new.id and kind in ('sale', 'price_drop');
  end if;
  -- The price, the percentage or a new offer must have moved it; losing an old "was" price is not a discount,
  -- and neither is a place in an offer that a cancelled order gave back.
  if price_now < price_before
     and (private.to_rupees(new.price) < private.to_rupees(old.price) or coalesce(new.discount, 0) > coalesce(old.discount, 0)
       or new.offer_id is distinct from old.offer_id) then
    delete from public.shop_notifications where item_id = new.id and kind = 'price_drop';
    insert into public.shop_notifications (kind, title, body, link, image, item_id, user_id, source)
      select 'price_drop', 'Price drop: ' || label,
        'It is in your bag and now costs ' || rupees || ' instead of ₹' || trim(to_char(price_before, 'FM999,999,999')) || '.',
        page, nullif(new.image, ''), new.id, c.id, 'auto'
      from public.customer_accounts c
      where c.cart @> jsonb_build_array(jsonb_build_object('productId', new.id));
    perform private.announce('sale', new.id, 'sale:' || new.id || ':' || current_date, 'Now for less: ' || label,
      rupees || ' instead of ₹' || trim(to_char(price_before, 'FM999,999,999')) || '.', page, new.image,
      '%s pieces now cost less', '/categories');
  end if;
  return null;
exception when others then
  -- A message is never worth losing the admin's product for.
  raise warning 'No notification for product %: %', new.id, sqlerrm;
  return null;
end $$;

drop trigger if exists announce_product on public.admin_product_catalog;
create trigger announce_product after insert or update of price, original_price, discount, status, visibility, offer_id, offer_price, offer_limit, offer_used
  on public.admin_product_catalog for each row execute function private.on_product_saved();
