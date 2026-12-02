-- The initial bootstrap path is one-time: it may create exactly the first platform admin.
-- Repeating the same call is idempotent; promoting a second account requires a separate,
-- audited platform-admin management operation after the initial operator is established.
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
  values (target_user_id, auth.uid(), left(coalesce(admin_note, ''), 500));
end;
$$;

revoke all on function tapmenu_private.bootstrap_platform_admin(uuid, text) from public, anon, authenticated;
grant execute on function tapmenu_private.bootstrap_platform_admin(uuid, text) to service_role;
