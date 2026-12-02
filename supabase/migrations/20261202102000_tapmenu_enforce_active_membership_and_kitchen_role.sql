-- Ensure every RLS membership helper honors profile disablement and restaurant suspension.
create or replace function tapmenu_private.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
 select (select auth.uid()) is not null
   and exists (select 1 from tapmenu_private.platform_admins pa
     join public.profiles p on p.id=pa.user_id and p.disabled_at is null
     where pa.user_id=(select auth.uid()));
$$;

create or replace function tapmenu_private.is_restaurant_member(target_restaurant uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select (select auth.uid()) is not null
   and exists (select 1 from public.restaurant_members rm
     join public.restaurants r on r.id=rm.restaurant_id and r.status='active'
     join public.profiles p on p.id=rm.user_id and p.disabled_at is null
     where rm.restaurant_id=target_restaurant and rm.user_id=(select auth.uid()) and rm.is_active=true);
$$;

create or replace function tapmenu_private.is_restaurant_owner(target_restaurant uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select (select auth.uid()) is not null
   and exists (select 1 from public.restaurant_members rm
     join public.restaurants r on r.id=rm.restaurant_id and r.status='active'
     join public.profiles p on p.id=rm.user_id and p.disabled_at is null
     where rm.restaurant_id=target_restaurant and rm.user_id=(select auth.uid())
       and rm.role='owner' and rm.is_active=true);
$$;

create or replace function tapmenu_private.is_restaurant_manager(p_restaurant_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (select 1 from public.restaurant_members rm
   join public.profiles p on p.id=rm.user_id and p.disabled_at is null
   join public.restaurants r on r.id=rm.restaurant_id and r.status='active'
   where rm.restaurant_id=p_restaurant_id and rm.user_id=(select auth.uid())
     and rm.is_active=true and rm.role in ('owner','manager'));
$$;

create or replace function tapmenu_private.is_restaurant_kitchen_staff(target_restaurant uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
 select (select auth.uid()) is not null
   and exists (select 1 from public.restaurant_members rm
     join public.restaurants r on r.id=rm.restaurant_id and r.status='active'
     join public.profiles p on p.id=rm.user_id and p.disabled_at is null
     where rm.restaurant_id=target_restaurant and rm.user_id=(select auth.uid())
       and rm.is_active=true and rm.role in ('owner','manager','kitchen'));
$$;

revoke all on function tapmenu_private.is_platform_admin() from public, anon;
revoke all on function tapmenu_private.is_restaurant_member(uuid) from public, anon;
revoke all on function tapmenu_private.is_restaurant_owner(uuid) from public, anon;
revoke all on function tapmenu_private.is_restaurant_manager(uuid) from public, anon;
revoke all on function tapmenu_private.is_restaurant_kitchen_staff(uuid) from public, anon;
grant execute on function tapmenu_private.is_platform_admin() to authenticated, service_role;
grant execute on function tapmenu_private.is_restaurant_member(uuid) to authenticated, service_role;
grant execute on function tapmenu_private.is_restaurant_owner(uuid) to authenticated, service_role;
grant execute on function tapmenu_private.is_restaurant_manager(uuid) to authenticated, service_role;
grant execute on function tapmenu_private.is_restaurant_kitchen_staff(uuid) to authenticated, service_role;

drop policy if exists kitchen_queue_staff_update on public.kitchen_order_items;
create policy kitchen_queue_staff_update on public.kitchen_order_items
for update to authenticated
using (tapmenu_private.is_restaurant_kitchen_staff(restaurant_id))
with check (tapmenu_private.is_restaurant_kitchen_staff(restaurant_id));
