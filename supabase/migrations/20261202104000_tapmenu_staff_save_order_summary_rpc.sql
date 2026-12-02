create or replace function public.staff_save_order_summary(p_order_id uuid,p_summary text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare rid uuid; role_name text;
begin
 select o.restaurant_id,rm.role into rid,role_name
 from public.orders o join public.restaurant_members rm on rm.restaurant_id=o.restaurant_id
 where o.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if rid is null or role_name not in ('owner','manager','kitchen','waiter','cashier')
   or not tapmenu_private.is_restaurant_member(rid) then
  raise exception 'Order not found or access denied';
 end if;
 update public.orders set ai_summary=left(coalesce(p_summary,''),2000),updated_at=now()
 where id=p_order_id and restaurant_id=rid;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_save_order_summary(uuid,text) from public,anon;
grant execute on function public.staff_save_order_summary(uuid,text) to authenticated,service_role;
