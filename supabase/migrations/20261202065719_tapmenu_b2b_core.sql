-- TapMenu Phase 1: secure B2B SaaS identity and tenant foundation.
-- Additive only: does not modify or drop the legacy Drizzle schema.

create schema if not exists tapmenu_private;
revoke all on schema tapmenu_private from public, anon, authenticated;
grant usage on schema tapmenu_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table tapmenu_private.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  note text not null default ''
);

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null default '',
  price_paise bigint not null default 0 check (price_paise >= 0),
  billing_interval text not null default 'monthly'
    check (billing_interval in ('monthly','quarterly','yearly','custom')),
  limits jsonb not null default '{}'::jsonb check (jsonb_typeof(limits) = 'object'),
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_code text not null unique default ('TM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text not null default '',
  status text not null default 'pending'
    check (status in ('pending','active','suspended','cancelled')),
  primary_owner_user_id uuid references auth.users(id) on delete restrict,
  plan_id uuid references public.subscription_plans(id) on delete set null,
  timezone text not null default 'Asia/Kolkata',
  currency char(3) not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','kitchen','waiter','cashier')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

-- Exactly one active owner membership per restaurant.
create unique index restaurant_members_one_owner
  on public.restaurant_members(restaurant_id)
  where role = 'owner' and is_active = true;
create index restaurant_members_user_active_idx
  on public.restaurant_members(user_id, is_active);
create index restaurants_status_idx on public.restaurants(status);

create table public.restaurant_settings (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  status text not null default 'trialing'
    check (status in ('trialing','active','past_due','paused','cancelled','expired')),
  starts_at timestamptz not null default now(),
  current_period_end timestamptz,
  external_customer_id text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id)
);

create table public.restaurant_invites (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager','kitchen','waiter','cashier')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index restaurant_invites_restaurant_idx on public.restaurant_invites(restaurant_id);

create table public.platform_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  restaurant_id uuid references public.restaurants(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);
create index platform_audit_logs_created_idx on public.platform_audit_logs(created_at desc);
create index platform_audit_logs_restaurant_idx on public.platform_audit_logs(restaurant_id, created_at desc);

-- A profile is created by the trusted Auth trigger; client-supplied user metadata is display-only.
create or replace function public.handle_new_tapmenu_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_tapmenu_user() from public, anon, authenticated;
drop trigger if exists on_tapmenu_auth_user_created on auth.users;
create trigger on_tapmenu_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_tapmenu_user();

-- Authorization helpers live outside the exposed API schema. SECURITY DEFINER is constrained
-- to the caller's auth.uid(); all object names are schema-qualified and search_path is empty.
create or replace function tapmenu_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1 from tapmenu_private.platform_admins pa
       where pa.user_id = (select auth.uid())
     );
$$;

create or replace function tapmenu_private.is_restaurant_member(target_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1 from public.restaurant_members rm
       join public.restaurants r on r.id = rm.restaurant_id
       where rm.restaurant_id = target_restaurant
         and rm.user_id = (select auth.uid())
         and rm.is_active = true
         and r.status = 'active'
     );
$$;

create or replace function tapmenu_private.is_restaurant_owner(target_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and exists (
       select 1 from public.restaurant_members rm
       join public.restaurants r on r.id = rm.restaurant_id
       where rm.restaurant_id = target_restaurant
         and rm.user_id = (select auth.uid())
         and rm.role = 'owner'
         and rm.is_active = true
         and r.status = 'active'
     );
$$;

revoke all on function tapmenu_private.is_platform_admin() from public, anon;
revoke all on function tapmenu_private.is_restaurant_member(uuid) from public, anon;
revoke all on function tapmenu_private.is_restaurant_owner(uuid) from public, anon;
grant execute on function tapmenu_private.is_platform_admin() to authenticated;
grant execute on function tapmenu_private.is_restaurant_member(uuid) to authenticated;
grant execute on function tapmenu_private.is_restaurant_owner(uuid) to authenticated;

-- RLS is enabled on every exposed application table. Grants and policies are deliberately narrow.
alter table public.profiles enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.restaurant_invites enable row level security;
alter table public.platform_audit_logs enable row level security;
alter table tapmenu_private.platform_admins enable row level security;

revoke all on public.profiles, public.subscription_plans, public.restaurants,
  public.restaurant_members, public.restaurant_settings, public.subscriptions,
  public.restaurant_invites, public.platform_audit_logs
from anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.subscription_plans to anon, authenticated;
grant select, update on public.restaurants to authenticated;
grant select, insert, update, delete on public.restaurant_members to authenticated;
grant select, update on public.restaurant_settings to authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.restaurant_invites to authenticated;
grant select on public.platform_audit_logs to authenticated;
grant all on public.profiles, public.subscription_plans, public.restaurants,
  public.restaurant_members, public.restaurant_settings, public.subscriptions,
  public.restaurant_invites, public.platform_audit_logs to service_role;

create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy plans_read_active on public.subscription_plans
  for select to anon, authenticated
  using (is_active = true or (select tapmenu_private.is_platform_admin()));

create policy restaurants_read_member_or_admin on public.restaurants
  for select to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_member(id))
  );
create policy restaurants_update_owner_or_admin on public.restaurants
  for update to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(id))
  )
  with check (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(id))
  );

create policy members_read_same_tenant_or_admin on public.restaurant_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_member(restaurant_id))
  );
create policy owner_add_staff_or_admin on public.restaurant_members
  for insert to authenticated
  with check (
    role <> 'owner'
    and (
      (select tapmenu_private.is_platform_admin())
      or (select tapmenu_private.is_restaurant_owner(restaurant_id))
    )
  );
create policy owner_update_staff_or_admin on public.restaurant_members
  for update to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or ((role <> 'owner') and (select tapmenu_private.is_restaurant_owner(restaurant_id)))
  )
  with check (
    (select tapmenu_private.is_platform_admin())
    or ((role <> 'owner') and (select tapmenu_private.is_restaurant_owner(restaurant_id)))
  );
create policy owner_remove_staff_or_admin on public.restaurant_members
  for delete to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or ((role <> 'owner') and (select tapmenu_private.is_restaurant_owner(restaurant_id)))
  );

create policy settings_read_member_or_admin on public.restaurant_settings
  for select to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_member(restaurant_id))
  );
create policy settings_update_owner_or_admin on public.restaurant_settings
  for update to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  )
  with check (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  );

create policy subscriptions_read_member_or_admin on public.subscriptions
  for select to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_member(restaurant_id))
  );

create policy invites_read_owner_or_admin on public.restaurant_invites
  for select to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  );
create policy invites_create_owner_or_admin on public.restaurant_invites
  for insert to authenticated
  with check (
    (select tapmenu_private.is_platform_admin())
    or (
      role <> 'owner'
      and invited_by = (select auth.uid())
      and (select tapmenu_private.is_restaurant_owner(restaurant_id))
    )
  );
create policy invites_update_owner_or_admin on public.restaurant_invites
  for update to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  )
  with check (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  );
create policy invites_delete_owner_or_admin on public.restaurant_invites
  for delete to authenticated
  using (
    (select tapmenu_private.is_platform_admin())
    or (select tapmenu_private.is_restaurant_owner(restaurant_id))
  );

create policy audit_read_platform_admin on public.platform_audit_logs
  for select to authenticated
  using ((select tapmenu_private.is_platform_admin()));

-- platform_admins has no client grants or policies. Only the trusted database owner/service role
-- can provision the first platform administrator. No public signup or user-editable metadata grants admin.
comment on table tapmenu_private.platform_admins is
  'Private allowlist for TapMenu platform administrators. Provision only through trusted operator SQL/service role.';
comment on column public.restaurants.owner_code is
  'Stable unique B2B Owner ID shown to the restaurant owner; not an authentication secret.';
comment on index public.restaurant_members_one_owner is
  'Enforces at most one active primary owner membership per restaurant.';
