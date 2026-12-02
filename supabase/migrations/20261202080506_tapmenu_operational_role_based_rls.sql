-- Tighten operational RLS: membership grants visibility, not blanket write access.
create or replace function tapmenu_private.is_restaurant_manager(p_restaurant_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists (
  select 1 from public.restaurant_members rm
  join public.profiles p on p.id=rm.user_id and p.disabled_at is null
  where rm.restaurant_id=p_restaurant_id and rm.user_id=(select auth.uid())
   and rm.is_active=true and rm.role in ('owner','manager')
 )
$$;
revoke all on function tapmenu_private.is_restaurant_manager(uuid) from public,anon;
grant execute on function tapmenu_private.is_restaurant_manager(uuid) to authenticated;

do $$
declare t text;
begin
 foreach t in array array[
 'branches','tables','nfc_cards','food_assets','kitchen_stations','menu_categories','menu_items',
 'menu_item_variants','customization_groups','customization_options','menu_item_customization_groups',
 'orders','order_items','order_item_customizations','order_status_history','kitchen_order_items',
 'employees','employee_assignments','notifications','assistance_requests','payment_records','coupons',
 'customer_feedback','support_requests','inventory_items','menu_item_recipes'
 ] loop
  execute format('drop policy if exists %I on public.%I',t||'_tenant_member_all',t);
  execute format('drop policy if exists %I on public.%I',t||'_member_read',t);
  execute format('create policy %I on public.%I for select to authenticated using (tapmenu_private.is_restaurant_member(restaurant_id))',t||'_member_read',t);
  execute format('revoke insert,update,delete on public.%I from authenticated',t);
 end loop;
end $$;

-- Management tables: only owners/managers may write.
do $$
declare t text;
begin
 foreach t in array array[
 'branches','tables','nfc_cards','food_assets','kitchen_stations','menu_categories','menu_items',
 'menu_item_variants','customization_groups','customization_options','menu_item_customization_groups',
 'employees','employee_assignments','coupons','support_requests','inventory_items','menu_item_recipes'
 ] loop
  execute format('grant insert,update,delete on public.%I to authenticated',t);
  execute format('create policy %I on public.%I for all to authenticated using (tapmenu_private.is_restaurant_manager(restaurant_id)) with check (tapmenu_private.is_restaurant_manager(restaurant_id))',t||'_manager_write',t);
 end loop;
end $$;

-- Order lifecycle writes are routed through trusted server functions only.
-- Staff can read order data; kitchen staff can see queue; no client can forge payment rows.
grant select on public.orders,public.order_items,public.order_item_customizations,public.order_status_history,
 public.kitchen_order_items,public.payment_records,public.notifications,public.assistance_requests,
 public.customer_feedback to authenticated;
grant update on public.kitchen_order_items to authenticated;
create policy kitchen_queue_staff_update on public.kitchen_order_items for update to authenticated
using (tapmenu_private.is_restaurant_member(restaurant_id))
with check (tapmenu_private.is_restaurant_member(restaurant_id));
grant update on public.assistance_requests to authenticated;
create policy assistance_staff_update on public.assistance_requests for update to authenticated
using (tapmenu_private.is_restaurant_member(restaurant_id))
with check (tapmenu_private.is_restaurant_member(restaurant_id));

-- Only owner/manager may view sensitive financial, feedback and support data.
drop policy if exists payment_records_member_read on public.payment_records;
create policy payment_records_manager_read on public.payment_records for select to authenticated
using (tapmenu_private.is_restaurant_manager(restaurant_id));
drop policy if exists customer_feedback_member_read on public.customer_feedback;
create policy customer_feedback_manager_read on public.customer_feedback for select to authenticated
using (tapmenu_private.is_restaurant_manager(restaurant_id));
drop policy if exists support_requests_member_read on public.support_requests;
create policy support_requests_manager_read on public.support_requests for select to authenticated
using (tapmenu_private.is_restaurant_manager(restaurant_id));

-- Restaurant-level owner/manager and subscription data retain their dedicated policies.
