-- Keep the exposed RPC as SECURITY INVOKER. The privileged implementation lives
-- in the non-exposed private schema, so PostgREST does not expose a SECURITY DEFINER endpoint.
create or replace function tapmenu_private.get_my_tapmenu_context()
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

revoke all on function tapmenu_private.get_my_tapmenu_context() from public, anon;
grant execute on function tapmenu_private.get_my_tapmenu_context() to authenticated;

create or replace function public.get_my_tapmenu_context()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select tapmenu_private.get_my_tapmenu_context();
$$;

revoke all on function public.get_my_tapmenu_context() from public, anon;
grant execute on function public.get_my_tapmenu_context() to authenticated;
