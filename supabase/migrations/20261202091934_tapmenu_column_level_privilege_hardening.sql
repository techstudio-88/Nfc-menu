-- Reduce direct authenticated table writes to the exact columns used by the
-- application. Privileged account/role changes stay in service-role Edge Functions
-- and order/kitchen/payment transitions stay in guarded RPCs.

revoke update on public.restaurants from authenticated;
grant update (name,tagline,logo_asset_id,cover_asset_id,primary_color,accent_color,theme,default_language,languages)
on public.restaurants to authenticated;

revoke update on public.restaurant_settings from authenticated;
grant update (currency,timezone,tax_rate_bps,tax_label,service_charge_bps,fee_paise,fee_label,
 auto_discount_bps,payment_methods,ordering_enabled,sound_enabled,auto_accept,online_provider,new_order_sound)
on public.restaurant_settings to authenticated;

revoke update on public.profiles from authenticated;
revoke insert,update,delete on public.restaurant_members from authenticated;
revoke insert,update,delete on public.restaurant_invites from authenticated;

revoke insert,update,delete on public.employees from authenticated;
grant update (on_duty) on public.employees to authenticated;
drop policy if exists employees_self_update_duty on public.employees;
create policy employees_self_update_duty on public.employees for update to authenticated
using (user_id=(select auth.uid()) and tapmenu_private.is_restaurant_member(restaurant_id))
with check (user_id=(select auth.uid()) and tapmenu_private.is_restaurant_member(restaurant_id));

revoke insert,update,delete on public.employee_assignments from authenticated;
revoke update on public.kitchen_order_items from authenticated;
drop policy if exists kitchen_queue_staff_update on public.kitchen_order_items;

revoke update on public.assistance_requests from authenticated;
grant update (status,resolved_at) on public.assistance_requests to authenticated;

revoke insert,update,delete on public.platform_config from authenticated;
