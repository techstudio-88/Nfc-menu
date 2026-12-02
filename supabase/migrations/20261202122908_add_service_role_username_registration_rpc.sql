create or replace function public.register_tapmenu_username(
  p_username text,
  p_user_id uuid,
  p_restaurant_id uuid,
  p_account_type text
)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
  if p_username is null
     or p_username <> lower(p_username)
     or p_username !~ '^[a-z0-9][a-z0-9._-]{2,29}$'
     or p_account_type not in ('owner','staff','platform_admin')
     or p_user_id is null then
    raise exception 'Invalid username registration' using errcode='22023';
  end if;
  insert into tapmenu_private.login_usernames(username,user_id,restaurant_id,account_type)
  values(p_username,p_user_id,p_restaurant_id,p_account_type);
exception
  when unique_violation then
    raise exception 'That username is already taken.' using errcode='23505';
end;
$$;
revoke all on function public.register_tapmenu_username(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.register_tapmenu_username(text,uuid,uuid,text) to service_role;
