-- The owner decides per product whether its cards show the percentage beside the price. The product page always shows it.
alter table public.admin_product_catalog
  add column if not exists show_card_discount boolean not null default true;
