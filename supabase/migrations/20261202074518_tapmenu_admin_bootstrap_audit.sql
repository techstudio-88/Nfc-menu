-- Keep a durable audit record for the one-time platform-admin bootstrap.
create or replace function tapmenu_private.bootstrap_platform_admin(
  target_user_id uuid,
  admin_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  note_value text := left(coalesce(admin_note, ''), 500);
begin
  if target_user_id is null then
    raise exception 'A target Auth user is required';
  end if;

  if exists (
    select 1 from tapmenu_private.platform_admins pa
    where pa.user_id = target_user_id
  ) then
    return;
  end if;

  if exists (select 1 from tapmenu_private.platform_admins) then
    raise exception 'Initial platform admin is already provisioned; use the audited admin-management flow';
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
  values (target_user_id, auth.uid(), note_value);

  insert into public.platform_audit_logs(
    actor_user_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    'platform_admin.bootstrap',
    'auth_user',
    target_user_id::text,
    jsonb_build_object('note', note_value)
  );
end;
$$;

revoke all on function tapmenu_private.bootstrap_platform_admin(uuid, text) from public, anon, authenticated;
grant execute on function tapmenu_private.bootstrap_platform_admin(uuid, text) to service_role;
