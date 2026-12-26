-- Replaces the open policies. Apply only after the site that sends x-reevibes-token is live.

-- Drop every existing policy on the shop tables, whatever it is called.
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in (
      'admin_product_catalog', 'homepage_layout', 'product_buckets', 'shop_coupons', 'product_reviews',
      'customer_accounts', 'shop_orders', 'return_requests', 'wallet_gift_cards',
      'user_addresses', 'user_cart_items', 'user_wishlists',
      'razorpay_webhook_events', 'shop_overview_metrics')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Signed-in admins manage everything the admin portal edits.
do $$
declare t text;
begin
  foreach t in array array[
      'admin_product_catalog', 'homepage_layout', 'product_buckets', 'shop_coupons', 'product_reviews',
      'customer_accounts', 'shop_orders', 'return_requests', 'wallet_gift_cards',
      'user_addresses', 'user_cart_items', 'user_wishlists',
      'razorpay_webhook_events', 'shop_overview_metrics']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy admin_all on public.%I for all to anon, authenticated '
      || 'using ((select private.session_is_admin())) with check ((select private.session_is_admin()))', t);
  end loop;
end $$;

-- What the storefront shows to everyone.
create policy public_read on public.admin_product_catalog for select to anon, authenticated using (true);
create policy public_read on public.homepage_layout for select to anon, authenticated using (true);
create policy public_read on public.product_buckets for select to anon, authenticated using (true);
create policy public_read on public.shop_coupons for select to anon, authenticated using (true);
create policy public_read_approved on public.product_reviews for select to anon, authenticated
  using (lower(status) = 'approved');

-- Reviewers' emails, account ids and order ids stay private even on approved reviews.
revoke select on public.product_reviews from anon, authenticated;
grant select (id, product_id, user_name, rating, comment, images, videos, review_date, status,
              product_name, product_image, created_at)
  on public.product_reviews to anon, authenticated;

-- A customer's own records. Orders and returns are written only by the backend.
create policy own_read on public.customer_accounts for select to anon, authenticated
  using (id = (select private.session_user_id()));
create policy own_update on public.customer_accounts for update to anon, authenticated
  using (id = (select private.session_user_id())) with check (id = (select private.session_user_id()));
create policy own_read on public.shop_orders for select to anon, authenticated
  using (user_id = (select private.session_user_id()));
create policy own_read on public.return_requests for select to anon, authenticated
  using (customer_id = (select private.session_user_id()));
create policy own_all on public.user_addresses for all to anon, authenticated
  using (user_id = (select private.session_user_id())) with check (user_id = (select private.session_user_id()));
create policy own_all on public.user_cart_items for all to anon, authenticated
  using (user_id = (select private.session_user_id())) with check (user_id = (select private.session_user_id()));
create policy own_all on public.user_wishlists for all to anon, authenticated
  using (user_id = (select private.session_user_id())) with check (user_id = (select private.session_user_id()));

-- Customers may edit their profile, but not their balance, role, status or email.
create or replace function private.guard_customer_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and not private.session_is_admin() then
    new.wallet_balance := old.wallet_balance;
    new.roles := old.roles;
    new.status := old.status;
    new.email := old.email;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists guard_customer_account on public.customer_accounts;
create trigger guard_customer_account before update on public.customer_accounts
  for each row execute function private.guard_customer_account();

-- TRUNCATE is not covered by row level security.
revoke truncate on all tables in schema public from anon, authenticated;
