-- Reviews with photos, order messages in the bell, and notifications for the phone app.
alter table public.shop_notifications drop constraint if exists shop_notifications_kind_check;
alter table public.shop_notifications add constraint shop_notifications_kind_check
  check (kind in ('product', 'collection', 'sale', 'price_drop', 'coupon', 'info', 'order', 'review'));

-- Photos customers add to a review or a return. Only the server reads and writes them.
create table if not exists private.customer_photos (
  id uuid primary key,
  owner_id text not null references public.customer_accounts (id) on delete cascade,
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists customer_photos_owner on private.customer_photos (owner_id);

create table if not exists private.app_devices (
  token text primary key check (char_length(token) <= 500),
  user_id text not null references public.customer_accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists app_devices_user on private.app_devices (user_id);
revoke all on private.customer_photos, private.app_devices from public, anon, authenticated;

create unique index if not exists product_reviews_once on public.product_reviews (user_id, product_id) where user_id is not null;
