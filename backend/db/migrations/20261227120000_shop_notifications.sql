-- Shop notifications, and bags and wishlists that follow the catalogue.
-- The database writes the automatic messages, so they appear however a product was saved.

create table if not exists public.shop_notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('product', 'collection', 'sale', 'price_drop', 'coupon', 'info')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 500),
  -- Only pages of this shop: a message must never send a customer to another site.
  link text check (link ~ '^/([^/\\]|$)' and char_length(link) <= 300),
  image text check (char_length(image) <= 1000),
  item_id text,
  -- Empty means every signed-in customer.
  user_id text references public.customer_accounts (id) on delete cascade,
  item_count integer not null default 1,
  source text not null default 'admin' check (source in ('admin', 'auto')),
  created_at timestamptz not null default now(),
  -- When it was handed to browsers.
  pushed_at timestamptz
);
create index if not exists shop_notifications_user on public.shop_notifications (user_id, created_at desc);
create index if not exists shop_notifications_item on public.shop_notifications (item_id);
create index if not exists shop_notifications_unpushed on public.shop_notifications (created_at) where pushed_at is null;

create table if not exists public.notification_state (
  user_id text primary key references public.customer_accounts (id) on delete cascade,
  read_at timestamptz not null default 'epoch',
  dismissed text[] not null default '{}'
);

alter table public.shop_notifications enable row level security;
alter table public.notification_state enable row level security;
grant select, insert, update, delete on public.shop_notifications, public.notification_state to anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant select, insert, update, delete on public.shop_notifications, public.notification_state to authenticated;
  end if;
end $$;
revoke truncate on public.shop_notifications, public.notification_state from anon, authenticated;

create policy admin_all on public.shop_notifications for all to anon, authenticated
  using ((select private.session_is_admin())) with check ((select private.session_is_admin()));
create policy own_read on public.shop_notifications for select to anon, authenticated
  using ((select private.session_user_id()) is not null
    and (user_id is null or user_id = (select private.session_user_id())));
create policy own_all on public.notification_state for all to anon, authenticated
  using (user_id = (select private.session_user_id())) with check (user_id = (select private.session_user_id()));

-- Reached only by the backend.
create table if not exists private.push_keys (
  id integer primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null
);
create table if not exists private.push_subscriptions (
  endpoint text primary key,
  user_id text not null references public.customer_accounts (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on private.push_subscriptions (user_id);
-- What has been announced already, so hiding and showing a product again stays quiet.
create table if not exists private.announced_items (key text primary key);
revoke all on private.push_keys, private.push_subscriptions, private.announced_items from public, anon, authenticated;

insert into private.announced_items (key)
  select 'product:' || id from public.admin_product_catalog
  union all select 'collection:' || id from public.product_buckets
on conflict do nothing;

create or replace function private.to_rupees(price text) returns numeric
language plpgsql immutable set search_path = '' as $$
begin
  return nullif(regexp_replace(coalesce(price, ''), '[^0-9.]', '', 'g'), '')::numeric;
exception when others then
  return null;
end $$;

-- Same rule as getProductPricing in the shop: a recorded original price wins over a percentage.
create or replace function private.selling_price(price text, original text, discount integer) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when coalesce(private.to_rupees(original), 0) in (0, private.to_rupees(price)) and coalesce(discount, 0) between 1 and 99
      then round(private.to_rupees(price) * (1 - discount / 100.0))
    else private.to_rupees(price)
  end
$$;

create or replace function private.is_listed(status text, visibility text) returns boolean
language sql immutable set search_path = '' as $$
  select upper(coalesce(nullif(status, ''), 'PUBLISHED')) = 'PUBLISHED' and upper(coalesce(visibility, '')) <> 'HIDDEN'
$$;

-- One message for everyone per item. Several items added in one sitting share one message.
create or replace function private.announce(
  what text, item text, announced_key text, new_title text, new_body text, new_link text, new_image text,
  many_title text, many_link text) returns void
language plpgsql set search_path = '' as $$
declare recent public.shop_notifications;
begin
  insert into private.announced_items (key) values (announced_key) on conflict do nothing;
  if not found then return; end if;
  select * into recent from public.shop_notifications
    where kind = what and source = 'auto' and user_id is null and created_at > now() - interval '30 minutes'
    order by created_at desc limit 1 for update;
  if found then
    update public.shop_notifications
      set item_count = recent.item_count + 1, title = format(many_title, recent.item_count + 1),
          body = 'Including ' || regexp_replace(new_title, '^[^:]+: ', '') || '.', link = many_link, image = coalesce(nullif(new_image, ''), image),
          item_id = null, created_at = now()
      where id = recent.id;
  else
    insert into public.shop_notifications (kind, title, body, link, image, item_id, source)
      values (what, left(new_title, 120), left(new_body, 500), new_link, nullif(new_image, ''), item, 'auto');
  end if;
end $$;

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
  price_now := private.selling_price(new.price, new.original_price, new.discount);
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

  price_before := private.selling_price(old.price, old.original_price, old.discount);
  if price_now > price_before then
    delete from public.shop_notifications where item_id = new.id and kind in ('sale', 'price_drop');
  end if;
  -- The price or the percentage itself must have moved; losing an old "was" price is not a discount.
  if price_now < price_before
     and (private.to_rupees(new.price) < private.to_rupees(old.price) or coalesce(new.discount, 0) > coalesce(old.discount, 0)) then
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

create or replace function private.on_bucket_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.hidden, false) then
    delete from public.shop_notifications where kind = 'collection' and item_id = new.id and source = 'auto';
  else
    perform private.announce('collection', new.id, 'collection:' || new.id,
      'New collection: ' || left(coalesce(nullif(new.name, ''), 'Just added'), 80), 'Have a look at the pieces we put together.',
      '/categories?bucketId=' || new.id, new.thumbnail, '%s new collections', '/categories?view=collections');
  end if;
  return null;
exception when others then
  raise warning 'No notification for collection %: %', new.id, sqlerrm;
  return null;
end $$;

create or replace function private.on_bucket_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shop_notifications where kind = 'collection' and item_id = old.id;
  return null;
end $$;

-- platform_users keeps its lists as text.
create or replace function private.without_product(list text, product text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  return (select coalesce(jsonb_agg(entry order by place), '[]'::jsonb)::text
    from jsonb_array_elements(list::jsonb) with ordinality as entries (entry, place)
    where coalesce(entry ->> 'productId', entry #>> '{}') is distinct from product);
exception when others then
  return list;
end $$;

-- Takes a product that no longer exists out of every bag and wishlist.
create or replace function private.forget_product(product text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.customer_accounts
    set cart = private.without_product(cart::text, product)::jsonb,
        wishlist = private.without_product(wishlist::text, product)::jsonb,
        updated_at = now()
    where cart @> jsonb_build_array(jsonb_build_object('productId', product)) or wishlist @> to_jsonb(product);
  update public.platform_users
    set cart = private.without_product(cart, product), wishlist = private.without_product(wishlist, product)
    where strpos(cart, product) > 0 or strpos(wishlist, product) > 0;
  delete from public.user_cart_items where product_id = product;
  delete from public.user_wishlists where product_id = product;
  delete from public.shop_notifications where item_id = product and kind in ('product', 'sale', 'price_drop');
end $$;

create or replace function private.on_product_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.forget_product(old.id);
  return null;
end $$;

revoke all on function private.to_rupees(text), private.selling_price(text, text, integer), private.is_listed(text, text),
  private.announce(text, text, text, text, text, text, text, text, text), private.on_product_saved(), private.on_bucket_saved(),
  private.on_bucket_deleted(), private.without_product(text, text), private.forget_product(text), private.on_product_deleted()
  from public;

drop trigger if exists announce_product on public.admin_product_catalog;
create trigger announce_product after insert or update of price, original_price, discount, status, visibility
  on public.admin_product_catalog for each row execute function private.on_product_saved();
drop trigger if exists forget_deleted_product on public.admin_product_catalog;
create trigger forget_deleted_product after delete on public.admin_product_catalog
  for each row execute function private.on_product_deleted();
drop trigger if exists announce_bucket on public.product_buckets;
create trigger announce_bucket after insert or update of hidden
  on public.product_buckets for each row execute function private.on_bucket_saved();
drop trigger if exists forget_deleted_bucket on public.product_buckets;
create trigger forget_deleted_bucket after delete on public.product_buckets
  for each row execute function private.on_bucket_deleted();

-- Products deleted before today are still in some bags and wishlists.
do $$
declare product text;
begin
  if not exists (select 1 from public.admin_product_catalog) then return; end if;
  for product in
    select distinct entry ->> 'productId' from public.customer_accounts, jsonb_array_elements(cart) entry where jsonb_typeof(cart) = 'array'
    union select distinct entry #>> '{}' from public.customer_accounts, jsonb_array_elements(wishlist) entry where jsonb_typeof(wishlist) = 'array'
    union select product_id from public.user_cart_items
    union select product_id from public.user_wishlists
  loop
    if product is not null and not exists (select 1 from public.admin_product_catalog where id = product) then
      perform private.forget_product(product);
    end if;
  end loop;
end $$;
