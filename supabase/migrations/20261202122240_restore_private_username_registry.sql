create table if not exists tapmenu_private.login_usernames (
  username text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  account_type text not null check (account_type in ('platform_admin','owner','staff')),
  created_at timestamptz not null default now(),
  constraint login_usernames_normalized check (
    username = lower(username)
    and username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'
  )
);
create index if not exists login_usernames_restaurant_idx
  on tapmenu_private.login_usernames(restaurant_id);
alter table tapmenu_private.login_usernames enable row level security;
revoke all on tapmenu_private.login_usernames from public, anon, authenticated;
grant select, insert, update, delete on tapmenu_private.login_usernames to service_role;
