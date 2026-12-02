create table if not exists tapmenu_private.login_usernames (
 username text primary key,
 user_id uuid not null unique references auth.users(id) on delete cascade,
 restaurant_id uuid references public.restaurants(id) on delete cascade,
 account_type text not null check (account_type in ('platform_admin','owner','staff')),
 created_at timestamptz not null default now(),
 constraint login_usernames_normalized check (username=lower(username) and username ~ '^[a-z0-9][a-z0-9._-]{2,29}$')
);
revoke all on tapmenu_private.login_usernames from public,anon,authenticated;
grant select,insert,update,delete on tapmenu_private.login_usernames to service_role;
create or replace function tapmenu_private.restaurant_subscription_active(p_restaurant_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.restaurants r join public.subscriptions s on s.restaurant_id=r.id where r.id=p_restaurant_id and r.status='active' and s.status in ('active','trialing') and (s.current_period_end is null or s.current_period_end>now())); $$;
revoke all on function tapmenu_private.restaurant_subscription_active(uuid) from public,anon,authenticated;
grant execute on function tapmenu_private.restaurant_subscription_active(uuid) to service_role;
do $$ begin
 if to_regprocedure('tapmenu_private.get_my_tapmenu_context_unchecked()') is null then
  alter function tapmenu_private.get_my_tapmenu_context() rename to get_my_tapmenu_context_unchecked;
 end if;
end $$;
create or replace function tapmenu_private.get_my_tapmenu_context()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare c jsonb; memberships jsonb;
begin
 c:=tapmenu_private.get_my_tapmenu_context_unchecked();
 if c is null or coalesce((c->>'is_platform_admin')::boolean,false) or coalesce((c->>'disabled')::boolean,true) then return c; end if;
 select coalesce(jsonb_agg(m),'[]'::jsonb) into memberships
 from jsonb_array_elements(coalesce(c->'memberships','[]'::jsonb)) m
 where tapmenu_private.restaurant_subscription_active((m->>'restaurant_id')::uuid);
 return jsonb_set(c,'{memberships}',coalesce(memberships,'[]'::jsonb),true);
end $$;
do $$ begin
 if to_regprocedure('public.get_public_menu_unchecked(text)') is null then
  alter function public.get_public_menu(text) rename to get_public_menu_unchecked;
 end if;
end $$;
create or replace function public.get_public_menu(p_slug text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare rid uuid;
begin
 select id into rid from public.restaurants where slug=lower(trim(p_slug)) and status='active';
 if rid is null or not tapmenu_private.restaurant_subscription_active(rid) then return null; end if;
 return public.get_public_menu_unchecked(p_slug);
end $$;
revoke all on function public.get_public_menu_unchecked(text) from public,anon,authenticated;
revoke all on function public.get_public_menu(text) from public;
grant execute on function public.get_public_menu(text) to anon,authenticated,service_role;
create or replace function tapmenu_private.enforce_active_subscription_on_order()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if not tapmenu_private.restaurant_subscription_active(new.restaurant_id) then
  raise exception 'Restaurant subscription is inactive or expired' using errcode='P0001';
 end if;
 return new;
end $$;
drop trigger if exists orders_require_active_subscription on public.orders;
create trigger orders_require_active_subscription before insert on public.orders for each row execute function tapmenu_private.enforce_active_subscription_on_order();
revoke all on function tapmenu_private.enforce_active_subscription_on_order() from public,anon,authenticated;
grant execute on function tapmenu_private.enforce_active_subscription_on_order() to service_role;
