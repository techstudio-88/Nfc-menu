-- Phase 1 greenfield operational backend security assertions.
do $$
declare t text;
begin
 foreach t in array array[
 'profiles','subscription_plans','restaurants','restaurant_members','restaurant_settings','subscriptions','restaurant_invites','platform_audit_logs',
 'branches','tables','nfc_cards','food_assets','kitchen_stations','menu_categories','menu_items','menu_item_variants',
 'customization_groups','customization_options','menu_item_customization_groups','orders','order_items','order_item_customizations',
 'order_status_history','kitchen_order_items','employees','employee_assignments','notifications','assistance_requests',
 'payment_records','coupons','customer_feedback','support_requests','workspace_access_requests','inventory_items','menu_item_recipes'
 ] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then
   raise exception 'RLS missing on public.%',t;
  end if;
 end loop;
 if has_table_privilege('anon','public.orders','insert') then raise exception 'anon must not directly insert orders'; end if;
 if has_table_privilege('anon','public.orders','select') then raise exception 'anon must not directly read orders'; end if;
 if has_table_privilege('authenticated','public.payment_records','insert') then raise exception 'client must not forge payment records'; end if;
 if has_table_privilege('authenticated','public.orders','insert') then raise exception 'client must use trusted order RPC'; end if;
 if not has_function_privilege('anon','public.get_public_menu(text)','execute') then raise exception 'public menu RPC unavailable'; end if;
 if not has_function_privilege('anon','public.place_guest_order(text,text,jsonb,text,text,text,text)','execute') then raise exception 'guest order RPC unavailable'; end if;
 if not has_function_privilege('anon','public.get_guest_order_status(text)','execute') then raise exception 'guest tracking RPC unavailable'; end if;
 if has_function_privilege('anon','tapmenu_private.is_restaurant_manager(uuid)','execute') then raise exception 'private manager helper exposed'; end if;
 if not exists(select 1 from storage.buckets where id='tapmenu-assets' and public=false) then raise exception 'private asset bucket missing'; end if;
 if exists(select 1 from pg_policies where schemaname='public' and tablename in ('orders','order_items','payment_records') and policyname like '%tenant_member_all') then
  raise exception 'legacy broad tenant write policy remains';
 end if;
end $$;
select 'PASS: 35-table RLS coverage, private writes, public RPC grants, private storage and role-based write policies' as verification;