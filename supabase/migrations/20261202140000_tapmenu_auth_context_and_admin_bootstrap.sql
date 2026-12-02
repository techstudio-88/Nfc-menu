-- Safe, caller-scoped Auth context for the Next.js SSR application.
-- The function accepts no user/tenant identifier: auth.uid() is the sole identity source.
create or replace function public.get_my_tapmenu_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id uuid := (select auth.uid());
  profile_disabled boolean;
  admin_flag boolean;
  member_rows jsonb;
begin
  if caller_id is null then
    return null;
  end if;

  select p.disabled_at is not null
    into profile_disabled
    from public.profiles p
    where p.id = caller_id;

  if not found then
    return jsonb_build_object('user_id', caller_id, 'disabled', true, 'is_platform_admin', false, 'memberships', '[]'::jsonb);
  end if;

  if coalesce(profile_disabled, true) then
    return jsonb_build_object('user_id', caller_id, 'disabled', true, 'is_platform_admin', false, 'memberships', '[]'::jsonb);
  end if;

  select exists (
    select 1 from tapmenu_private.platform_admins pa
    where pa.user_id = caller_id
  ) into admin_flag;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'restaurant_id', r.id,
        'slug', r.slug,
        'name', r.name,
        'status', r.status,
        'role', rm.role
      ) order by r.created_at asc
    ),
    '[]'::jsonb
  )
  into member_rows
  from public.restaurant_members rm
  join public.restaurants r on r.id = rm.restaurant_id
  where rm.user_id = caller_id and rm.is_active = true;

  return jsonb_build_object(
    'user_id', caller_id,
    'disabled', false,
    'is_platform_admin', coalesce(admin_flag, false),
    'memberships', coalesce(member_rows, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_tapmenu_context() from public, anon;
grant execute on function public.get_my_tapmenu_context() to authenticated;

-- Trusted first-admin bootstrap. This can only be called with the server-only service role
-- and only for an Auth user whose email has already been verified by Supabase Auth.
create or replace function tapmenu_private.bootstrap_platform_admin(
  target_user_id uuid,
  admin_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_user_id is null then
    raise exception 'A target Auth user is required';
  end if;

  if not exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where u.id = target_user_id
      and u.email_confirmed_at is not null
      and p.disabled_at is null
  ) then
    raise exception 'Target must be an active Auth user with a verified email';
  end if;

  insert into tapmenu_private.platform_admins(user_id, created_by, note)
  values (target_user_id, auth.uid(), left(coalesce(admin_note, ''), 500))
  on conflict (user_id) do nothing;
end;
$$;

revoke all on function tapmenu_private.bootstrap_platform_admin(uuid, text) from public, anon, authenticated;
grant execute on function tapmenu_private.bootstrap_platform_admin(uuid, text) to service_role;
