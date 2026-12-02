create or replace function tapmenu_private.restaurant_subscription_active(p_restaurant_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.restaurants r join public.subscriptions s on s.restaurant_id=r.id where r.id=p_restaurant_id and r.status='active' and s.status in ('active','trialing') and s.current_period_end>now()); $$;
revoke all on function tapmenu_private.restaurant_subscription_active(uuid) from public,anon,authenticated;
grant execute on function tapmenu_private.restaurant_subscription_active(uuid) to service_role;
drop table if exists tapmenu_private.login_usernames;
