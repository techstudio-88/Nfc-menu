-- Subscription expiry regression. Run in SQL Editor; all fixtures roll back.
begin;
do $tapmenu_expiry$
declare
  u uuid := gen_random_uuid();
  r uuid;
  plan uuid;
  ctx jsonb;
begin
  select id into plan from public.subscription_plans where is_active order by created_at limit 1;
  if plan is null then raise exception 'An active subscription plan is required'; end if;

  insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values(u,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
    'qa-expiry-owner@tapmenu.invalid','x',now(),
    '{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Expiry Owner"}'::jsonb,now(),now());

  insert into public.restaurants(name,slug,status,primary_owner_user_id,plan_id)
  values('QA Expiry Restaurant','qa-expiry-restaurant','active',u,plan)
  returning id into r;
  insert into public.restaurant_members(restaurant_id,user_id,role,is_active)
  values(r,u,'owner',true);
  insert into public.subscriptions(restaurant_id,plan_id,status,current_period_end)
  values(r,plan,'active',now()+interval '1 day');

  perform set_config('request.jwt.claim.sub',u::text,true);
  ctx := public.get_my_tapmenu_context();
  if jsonb_array_length(coalesce(ctx->'memberships','[]'::jsonb)) <> 1 then
    raise exception 'Active subscription should expose one owner membership: %',ctx;
  end if;
  if public.get_public_menu('qa-expiry-restaurant') is null then
    -- A newly provisioned restaurant without a published menu may return null,
    -- so the authoritative subscription guard is asserted below as well.
    if not tapmenu_private.restaurant_subscription_active(r) then
      raise exception 'Active subscription unexpectedly failed the guard';
    end if;
  end if;

  update public.subscriptions
    set current_period_end=now()-interval '1 minute'
    where restaurant_id=r;

  ctx := public.get_my_tapmenu_context();
  if jsonb_array_length(coalesce(ctx->'memberships','[]'::jsonb)) <> 0 then
    raise exception 'Expired subscription retained owner membership context: %',ctx;
  end if;
  if tapmenu_private.restaurant_subscription_active(r) then
    raise exception 'Expired subscription passed active-subscription guard';
  end if;
  if public.get_public_menu('qa-expiry-restaurant') is not null then
    raise exception 'Expired restaurant public menu remained published';
  end if;
end;
$tapmenu_expiry$;
rollback;
