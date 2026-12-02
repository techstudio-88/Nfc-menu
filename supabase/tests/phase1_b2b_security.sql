-- TapMenu Phase 1 schema/security smoke tests.
-- Run with: supabase test db (or execute this file in the SQL editor as postgres).
do $tapmenu$
declare
  expected text[] := array[
    'profiles','subscription_plans','restaurants','restaurant_members',
    'restaurant_settings','subscriptions','restaurant_invites','platform_audit_logs'
  ];
  t text;
begin
  foreach t in array expected loop
    if not exists (
      select 1 from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = t
        and c.relkind = 'r' and c.relrowsecurity
    ) then
      raise exception 'RLS missing or table missing: public.%', t;
    end if;
  end loop;

  if has_table_privilege('anon', 'public.profiles', 'select') then
    raise exception 'anon must not read profiles';
  end if;
  if has_table_privilege('authenticated', 'public.profiles', 'update') then
    raise exception 'authenticated must not have unrestricted profile update';
  end if;
  if has_function_privilege('anon', 'tapmenu_private.is_platform_admin()', 'execute') then
    raise exception 'anon must not execute platform-admin helper';
  end if;
  if has_table_privilege('authenticated', 'tapmenu_private.platform_admins', 'select') then
    raise exception 'authenticated must not read platform admin allowlist';
  end if;
  if not exists (
    select 1 from pg_indexes
    where schemaname = 'public' and indexname = 'restaurant_members_one_owner'
  ) then
    raise exception 'single-owner uniqueness index missing';
  end if;
  if not exists (
    select 1 from pg_trigger
    where tgname = 'on_tapmenu_auth_user_created' and not tgisinternal
  ) then
    raise exception 'Auth profile trigger missing';
  end if;

  if not has_function_privilege('authenticated', 'public.get_my_tapmenu_context()', 'execute') then
    raise exception 'Authenticated users must be able to read only their own Auth context';
  end if;
  if has_function_privilege('anon', 'public.get_my_tapmenu_context()', 'execute') then
    raise exception 'anon must not execute Auth context function';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'get_my_tapmenu_context' and p.prosecdef
  ) then
    raise exception 'exposed Auth context RPC must not be SECURITY DEFINER';
  end if;
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'tapmenu_private' and p.proname = 'get_my_tapmenu_context' and p.prosecdef
  ) then
    raise exception 'private Auth context helper must be SECURITY DEFINER';
  end if;
  if position('tapmenu_private.get_my_tapmenu_context' in pg_get_functiondef('public.get_my_tapmenu_context()'::regprocedure)) = 0 then
    raise exception 'exposed context RPC must delegate to private helper';
  end if;
  if has_function_privilege('authenticated', 'tapmenu_private.bootstrap_platform_admin(uuid,text)', 'execute') then
    raise exception 'authenticated users must not bootstrap platform admins';
  end if;
  if has_function_privilege('anon', 'tapmenu_private.bootstrap_platform_admin(uuid,text)', 'execute') then
    raise exception 'anon must not bootstrap platform admins';
  end if;
  if not has_function_privilege('service_role', 'tapmenu_private.bootstrap_platform_admin(uuid,text)', 'execute') then
    raise exception 'service role admin bootstrap grant missing';
  end if;
  if not has_schema_privilege('service_role', 'tapmenu_private', 'usage') then
    raise exception 'service role must have private schema usage for trusted bootstrap';
  end if;
  if not has_function_privilege('service_role', 'public.register_tapmenu_username(text,uuid,uuid,text)', 'execute') then
    raise exception 'service-role username registration grant missing';
  end if;
  if has_function_privilege('anon', 'public.register_tapmenu_username(text,uuid,uuid,text)', 'execute')
    or has_function_privilege('authenticated', 'public.register_tapmenu_username(text,uuid,uuid,text)', 'execute') then
    raise exception 'Untrusted roles must not register usernames';
  end if;
  if has_table_privilege('authenticated', 'tapmenu_private.login_usernames', 'select')
    or has_table_privilege('anon', 'tapmenu_private.login_usernames', 'select') then
    raise exception 'Username registry must remain private';
  end if;
  if position('Initial platform admin is already provisioned' in pg_get_functiondef('tapmenu_private.bootstrap_platform_admin(uuid,text)'::regprocedure)) = 0 then
    raise exception 'platform admin bootstrap must be one-time';
  end if;
  if position('platform_admin.bootstrap' in pg_get_functiondef('tapmenu_private.bootstrap_platform_admin(uuid,text)'::regprocedure)) = 0 then
    raise exception 'platform admin bootstrap audit event missing';
  end if;

  -- Guest order/assistance/tracking RPCs are anonymous-only. Public-menu read
  -- remains available to authenticated sessions so signed-in owners can scan QR codes.
  if has_function_privilege('authenticated', 'public.create_public_assistance(text,text,text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.get_guest_order_status(text)', 'execute')
    or has_function_privilege('authenticated', 'public.get_public_asset(uuid,boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.place_guest_order(text,text,jsonb,text,text,text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.quote_public_coupon(text,text,bigint)', 'execute')
    or has_function_privilege('authenticated', 'public.resolve_public_table(text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.submit_guest_feedback(text,integer,text)', 'execute') then
    raise exception 'Authenticated role must not execute guest-only SECURITY DEFINER RPCs';
  end if;
  if not has_function_privilege('anon', 'public.place_guest_order(text,text,jsonb,text,text,text,text,text)', 'execute')
    or not has_function_privilege('anon', 'public.get_public_menu(text)', 'execute') then
    raise exception 'Anonymous guest menu/order RPC grants are missing';
  end if;

end;
$tapmenu$;

select 'TapMenu Phase 1 schema/security smoke tests passed' as result;
