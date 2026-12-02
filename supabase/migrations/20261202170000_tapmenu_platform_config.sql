create table if not exists public.platform_config(
 key text primary key, value jsonb not null default 'null'::jsonb,
 updated_at timestamptz not null default now(), updated_by uuid references auth.users(id) on delete set null
);
alter table public.platform_config enable row level security;
revoke all on public.platform_config from anon,authenticated;
grant select,insert,update,delete on public.platform_config to authenticated;
drop policy if exists platform_config_admin_all on public.platform_config;
create policy platform_config_admin_all on public.platform_config for all to authenticated
using (tapmenu_private.is_platform_admin()) with check (tapmenu_private.is_platform_admin());
