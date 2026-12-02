-- Complete greenfield TapMenu operational backend. No legacy database is assumed.
create extension if not exists pgcrypto;

-- Extend the existing B2B tenant foundation with restaurant presentation/settings.
alter table public.restaurants add column if not exists tagline text not null default '';
alter table public.restaurants add column if not exists logo_asset_id uuid;
alter table public.restaurants add column if not exists cover_asset_id uuid;
alter table public.restaurants add column if not exists primary_color text not null default '#f59e0b';
alter table public.restaurants add column if not exists accent_color text not null default '#ea580c';
alter table public.restaurants add column if not exists theme text not null default 'noir';
alter table public.restaurants add column if not exists default_language text not null default 'en';
alter table public.restaurants add column if not exists languages jsonb not null default '["en"]'::jsonb;

-- Operational settings retained as JSON to permit additive settings evolution.
alter table public.restaurant_settings add column if not exists currency text not null default 'INR';
alter table public.restaurant_settings add column if not exists timezone text not null default 'Asia/Kolkata';
alter table public.restaurant_settings add column if not exists tax_rate_bps integer not null default 0;
alter table public.restaurant_settings add column if not exists tax_label text not null default 'Tax';
alter table public.restaurant_settings add column if not exists service_charge_bps integer not null default 0;
alter table public.restaurant_settings add column if not exists fee_paise integer not null default 0;
alter table public.restaurant_settings add column if not exists fee_label text not null default 'Fee';
alter table public.restaurant_settings add column if not exists auto_discount_bps integer not null default 0;
alter table public.restaurant_settings add column if not exists payment_methods jsonb not null default '{"cash":true,"upi":true,"card":false}'::jsonb;
alter table public.restaurant_settings add column if not exists ordering_enabled boolean not null default true;
alter table public.restaurant_settings add column if not exists sound_enabled boolean not null default true;
alter table public.restaurant_settings add column if not exists auto_accept boolean not null default false;

create table if not exists public.branches (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, address text not null default '', phone text not null default '', active boolean not null default true,
 created_at timestamptz not null default now()
);
create index if not exists branches_rest_idx on public.branches(restaurant_id);

create table if not exists public.tables (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 branch_id uuid not null references public.branches(id) on delete cascade, code text not null, label text not null default '',
 seats integer not null default 4 check(seats between 1 and 100), active boolean not null default true, created_at timestamptz not null default now(),
 unique(restaurant_id,code)
);
create index if not exists tables_branch_idx on public.tables(branch_id);

create table if not exists public.nfc_cards (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 table_id uuid references public.tables(id) on delete set null, token text not null unique, label text not null default '',
 active boolean not null default true, created_at timestamptz not null default now()
);
create index if not exists nfc_cards_rest_idx on public.nfc_cards(restaurant_id);

create table if not exists public.food_assets (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 kind text not null check(kind in ('image','model','logo','cover')), filename text not null, mime text not null,
 size bigint not null default 0 check(size>=0), storage_bucket text, storage_path text not null, thumbnail_path text,
 is_demo boolean not null default false, created_at timestamptz not null default now(), unique(storage_bucket,storage_path)
);
create index if not exists food_assets_rest_idx on public.food_assets(restaurant_id);

create table if not exists public.kitchen_stations (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, sort integer not null default 0, active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.menu_categories (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, description text not null default '', translations jsonb not null default '{}'::jsonb,
 station_id uuid references public.kitchen_stations(id) on delete set null, sort integer not null default 0,
 active boolean not null default true, available_from time, available_to time, created_at timestamptz not null default now()
);
create index if not exists menu_categories_rest_idx on public.menu_categories(restaurant_id,active,sort);

create table if not exists public.menu_items (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 category_id uuid not null references public.menu_categories(id) on delete cascade, name text not null, description text not null default '',
 translations jsonb not null default '{}'::jsonb, ingredients jsonb not null default '[]'::jsonb,
 base_price_paise integer not null default 0 check(base_price_paise>=0),
 image_asset_id uuid references public.food_assets(id) on delete set null, image_url text,
 model_asset_id uuid references public.food_assets(id) on delete set null, visual text not null default 'generic',
 station_id uuid references public.kitchen_stations(id) on delete set null, available boolean not null default true,
 featured boolean not null default false, prep_minutes integer not null default 10 check(prep_minutes>=0),
 available_from time, available_to time, sort integer not null default 0, created_at timestamptz not null default now()
);
create index if not exists menu_items_rest_idx on public.menu_items(restaurant_id,available,sort);
create index if not exists menu_items_category_idx on public.menu_items(category_id);

create table if not exists public.menu_item_variants (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 item_id uuid not null references public.menu_items(id) on delete cascade, name text not null,
 price_delta_paise integer not null default 0, is_default boolean not null default false,
 available boolean not null default true, sort integer not null default 0
);
create index if not exists menu_variants_item_idx on public.menu_item_variants(item_id);

create table if not exists public.customization_groups (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, kind text not null default 'choice' check(kind in ('choice','add','remove')),
 min_select integer not null default 0, max_select integer not null default 1, allow_quantity boolean not null default false,
 max_qty integer not null default 1, rule jsonb, translations jsonb not null default '{}'::jsonb,
 sort integer not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.customization_options (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 group_id uuid not null references public.customization_groups(id) on delete cascade, name text not null,
 translations jsonb not null default '{}'::jsonb, price_paise integer not null default 0,
 price_by_size jsonb not null default '{}'::jsonb, available boolean not null default true,
 is_default boolean not null default false, layer text, sort integer not null default 0
);
create index if not exists customization_options_group_idx on public.customization_options(group_id);
create table if not exists public.menu_item_customization_groups (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 item_id uuid not null references public.menu_items(id) on delete cascade,
 group_id uuid not null references public.customization_groups(id) on delete cascade, sort integer not null default 0,
 unique(item_id,group_id)
);

create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 branch_id uuid references public.branches(id) on delete set null, table_id uuid references public.tables(id) on delete set null,
 table_code text not null default '', order_no bigint not null, public_token text not null unique,
 client_key text not null, customer_key text, status text not null default 'placed'
 check(status in ('placed','accepted','preparing','ready','served','completed','cancelled')),
 subtotal_paise integer not null check(subtotal_paise>=0), discount_paise integer not null default 0,
 tax_paise integer not null default 0, service_charge_paise integer not null default 0, fees_paise integer not null default 0,
 total_paise integer not null check(total_paise>=0), currency text not null default 'INR',
 payment_method text not null default 'cash', payment_status text not null default 'pending'
 check(payment_status in ('pending','paid','failed','refunded')),
 coupon_code text, notes text not null default '', language text not null default 'en',
 ai_summary text, priority boolean not null default false, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(restaurant_id,order_no), unique(restaurant_id,client_key)
);
create index if not exists orders_rest_status_idx on public.orders(restaurant_id,status,created_at desc);
create index if not exists orders_customer_idx on public.orders(restaurant_id,customer_key);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 menu_item_id uuid references public.menu_items(id) on delete set null, name_snapshot text not null,
 variant_name_snapshot text, unit_price_paise integer not null, quantity integer not null check(quantity>0),
 line_total_paise integer not null, unit_cost_snapshot_paise integer not null default 0,
 instructions text not null default '', station_id uuid references public.kitchen_stations(id) on delete set null,
 station_name text not null default ''
);
create index if not exists order_items_order_idx on public.order_items(order_id);
create table if not exists public.order_item_customizations (
 id uuid primary key default gen_random_uuid(), order_item_id uuid not null references public.order_items(id) on delete cascade,
 restaurant_id uuid not null references public.restaurants(id) on delete cascade, option_id uuid,
 group_name text not null, option_name text not null, action text not null,
 quantity integer not null default 1, price_delta_paise integer not null default 0
);
create table if not exists public.order_status_history (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 restaurant_id uuid not null references public.restaurants(id) on delete cascade, from_status text, to_status text not null,
 actor_name text not null default 'system', note text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.kitchen_order_items (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade,
 order_item_id uuid not null references public.order_items(id) on delete cascade,
 station_id uuid not null references public.kitchen_stations(id) on delete cascade,
 status text not null default 'placed', started_at timestamptz, ready_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists kitchen_queue_idx on public.kitchen_order_items(restaurant_id,station_id,status,created_at);

create table if not exists public.employees (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 user_id uuid references auth.users(id) on delete set null, name text not null, title text not null default 'waiter',
 station_id uuid references public.kitchen_stations(id) on delete set null, on_duty boolean not null default true,
 active boolean not null default true, created_at timestamptz not null default now(), unique(restaurant_id,user_id)
);
create table if not exists public.employee_assignments (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade,
 employee_id uuid not null references public.employees(id) on delete cascade,
 created_at timestamptz not null default now(), unique(order_id)
);
create table if not exists public.notifications (
 id bigint generated always as identity primary key, restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 target_type text not null, target_id uuid, type text not null, title text not null, body text not null default '',
 order_id uuid references public.orders(id) on delete cascade, attempts integer not null default 0,
 delivered_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists notifications_target_idx on public.notifications(restaurant_id,target_type,target_id,id);

create table if not exists public.assistance_requests (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 table_id uuid references public.tables(id) on delete set null, table_code text not null default '',
 kind text not null default 'waiter', message text not null default '', status text not null default 'open',
 created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists public.payment_records (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade, provider text not null default 'manual',
 method text not null, amount_paise integer not null check(amount_paise>=0), currency text not null default 'INR',
 status text not null default 'pending', external_ref text, created_at timestamptz not null default now(), paid_at timestamptz
);
create index if not exists payment_records_rest_idx on public.payment_records(restaurant_id,created_at desc);
create table if not exists public.coupons (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 code text not null, kind text not null default 'percent' check(kind in ('percent','fixed')),
 value integer not null, min_subtotal_paise integer not null default 0, max_uses integer,
 used_count integer not null default 0, expires_at timestamptz, active boolean not null default true,
 created_at timestamptz not null default now(), unique(restaurant_id,code)
);
create table if not exists public.customer_feedback (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 order_id uuid references public.orders(id) on delete set null, rating integer not null check(rating between 1 and 5),
 comment text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.support_requests (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 subject text not null, message text not null, status text not null default 'open',
 reply text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.workspace_access_requests (
 id uuid primary key default gen_random_uuid(), name text not null, restaurant_name text not null,
 email text not null, phone text not null default '', city text not null default '', message text not null default '',
 status text not null default 'pending', admin_note text not null default '', created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index if not exists workspace_access_status_idx on public.workspace_access_requests(status,created_at);
create table if not exists public.inventory_items (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, unit text not null default 'pcs', stock numeric(14,3) not null default 0,
 low_stock_at numeric(14,3) not null default 5, cost_per_unit_paise integer not null default 0,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.menu_item_recipes (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 menu_item_id uuid not null references public.menu_items(id) on delete cascade,
 inventory_item_id uuid not null references public.inventory_items(id) on delete cascade,
 quantity_per_item numeric(14,3) not null, created_at timestamptz not null default now(),
 unique(menu_item_id,inventory_item_id)
);

-- Complete tenant isolation: every tenant-owned operational table is inaccessible
-- unless the JWT subject is an active member of that exact restaurant.
do $$
declare t text;
begin
 foreach t in array array[
 'branches','tables','nfc_cards','food_assets','kitchen_stations','menu_categories','menu_items',
 'menu_item_variants','customization_groups','customization_options','menu_item_customization_groups',
 'orders','order_items','order_item_customizations','order_status_history','kitchen_order_items',
 'employees','employee_assignments','notifications','assistance_requests','payment_records','coupons',
 'customer_feedback','support_requests','inventory_items','menu_item_recipes'
 ] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from anon, authenticated',t);
   execute format('grant select,insert,update,delete on public.%I to authenticated',t);
   execute format('create policy %I on public.%I for all to authenticated using (tapmenu_private.is_restaurant_member(restaurant_id)) with check (tapmenu_private.is_restaurant_member(restaurant_id))',t||'_tenant_member_all',t);
 end loop;
end $$;

alter table public.workspace_access_requests enable row level security;
revoke all on public.workspace_access_requests from anon,authenticated;
grant insert on public.workspace_access_requests to anon,authenticated;
create policy workspace_access_public_insert on public.workspace_access_requests for insert to anon,authenticated with check (
 length(trim(name)) between 2 and 120 and length(trim(restaurant_name)) between 2 and 160
 and length(trim(email)) between 5 and 254 and status='pending' and admin_note=''
);

-- Anonymous guests may read only published menu/catalog data. Guest order writes
-- are deliberately RPC-only; direct table INSERT is not granted.
do $$
declare t text;
begin
 foreach t in array array['menu_categories','menu_items','menu_item_variants','customization_groups','customization_options','menu_item_customization_groups','kitchen_stations'] loop
   execute format('grant select on public.%I to anon',t);
   execute format('create policy %I on public.%I for select to anon using (exists(select 1 from public.restaurants r where r.id=restaurant_id and r.status=''active''))',t||'_public_active_menu_read',t);
 end loop;
end $$;

-- Private, server-only media storage. Never expose arbitrary binary uploads through table grants.
create index if not exists restaurants_status_idx on public.restaurants(status);
