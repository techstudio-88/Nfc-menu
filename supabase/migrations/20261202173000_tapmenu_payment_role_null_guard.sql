create or replace function public.staff_mark_order_paid(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare o public.orders%rowtype; role_name text;
begin
 select rm.role into role_name from public.restaurant_members rm join public.orders x on x.restaurant_id=rm.restaurant_id
 where x.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if role_name is null or role_name not in ('owner','manager','cashier') then raise exception 'Cashier or management role required';end if;
 select * into o from public.orders where id=p_order_id for update;
 if o.id is null then raise exception 'Order not found';end if;
 update public.orders set payment_status='paid',updated_at=now() where id=p_order_id;
 update public.payment_records set status='paid',paid_at=now() where order_id=p_order_id and status='pending';
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_mark_order_paid(uuid) from public,anon;
grant execute on function public.staff_mark_order_paid(uuid) to authenticated;