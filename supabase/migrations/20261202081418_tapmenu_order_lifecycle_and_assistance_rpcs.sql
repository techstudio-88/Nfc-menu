create or replace function public.create_public_assistance(p_slug text,p_table_code text,p_card_token text,p_kind text,p_message text default '')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare t jsonb; rid uuid; tid uuid; code text; aid uuid;
begin
 t:=public.resolve_public_table(p_slug,p_table_code,p_card_token);
 if t->>'status'<>'ok' then raise exception 'Invalid restaurant table'; end if;
 tid:=(t->>'table_id')::uuid;code:=t->>'code';
 select restaurant_id into rid from public.tables where id=tid;
 if p_kind not in ('waiter','bill','water','help','payment') then p_kind:='waiter';end if;
 insert into public.assistance_requests(restaurant_id,table_id,table_code,kind,message)
 values(rid,tid,code,p_kind,left(coalesce(p_message,''),500)) returning id into aid;
 insert into public.notifications(restaurant_id,target_type,type,title,body)
 values(rid,'owner','assist','Customer needs assistance','Table '||code||' requested '||p_kind);
 return jsonb_build_object('ok',true,'id',aid);
end;
$$;
revoke all on function public.create_public_assistance(text,text,text,text,text) from public;
grant execute on function public.create_public_assistance(text,text,text,text,text) to anon,authenticated;

create or replace function public.staff_change_order_status(p_order_id uuid,p_to_status text,p_note text default '')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare o public.orders%rowtype; role_name text;
begin
 select rm.role into role_name from public.restaurant_members rm
 join public.orders x on x.restaurant_id=rm.restaurant_id
 where x.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if role_name is null then raise exception 'Order not found or access denied';end if;
 if p_to_status not in ('accepted','preparing','ready','served','completed','cancelled') then raise exception 'Invalid order status';end if;
 if role_name not in ('owner','manager','kitchen','waiter','cashier') then raise exception 'Not authorized';end if;
 if p_to_status='cancelled' and role_name not in ('owner','manager') then raise exception 'Only management may cancel orders';end if;
 select * into o from public.orders where id=p_order_id for update;
 if o.status in ('completed','cancelled') then raise exception 'Order is already closed';end if;
 update public.orders set status=p_to_status,updated_at=now() where id=o.id;
 insert into public.order_status_history(order_id,restaurant_id,from_status,to_status,actor_name,note)
 values(o.id,o.restaurant_id,o.status,p_to_status,role_name,left(coalesce(p_note,''),200));
 if p_to_status='preparing' then update public.kitchen_order_items set status='preparing',started_at=coalesce(started_at,now()) where order_id=o.id and status in ('placed','accepted');end if;
 if p_to_status='ready' then update public.kitchen_order_items set status='ready',ready_at=now() where order_id=o.id and status in ('placed','accepted','preparing');end if;
 if p_to_status='completed' then update public.kitchen_order_items set status='completed' where order_id=o.id;end if;
 return jsonb_build_object('ok',true,'status',p_to_status);
end;
$$;
revoke all on function public.staff_change_order_status(uuid,text,text) from public,anon;
grant execute on function public.staff_change_order_status(uuid,text,text) to authenticated;

create or replace function public.staff_change_kitchen_status(p_order_id uuid,p_station_id uuid,p_to_status text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare rid uuid; role_name text;
begin
 select o.restaurant_id,rm.role into rid,role_name from public.orders o join public.restaurant_members rm on rm.restaurant_id=o.restaurant_id
 where o.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if rid is null then raise exception 'Order not found or access denied';end if;
 if role_name not in ('owner','manager','kitchen') then raise exception 'Kitchen role required';end if;
 if not exists(select 1 from public.kitchen_stations where id=p_station_id and restaurant_id=rid and active) then raise exception 'Invalid kitchen station';end if;
 if p_to_status not in ('accepted','preparing','ready','completed','cancelled') then raise exception 'Invalid kitchen status';end if;
 update public.kitchen_order_items set status=p_to_status,
  started_at=case when p_to_status='preparing' then coalesce(started_at,now()) else started_at end,
  ready_at=case when p_to_status='ready' then now() else ready_at end
 where order_id=p_order_id and station_id=p_station_id;
 if not found then raise exception 'No items for this station';end if;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_change_kitchen_status(uuid,uuid,text) from public,anon;
grant execute on function public.staff_change_kitchen_status(uuid,uuid,text) to authenticated;

create or replace function public.staff_assign_order(p_order_id uuid,p_employee_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare rid uuid; role_name text;
begin
 select o.restaurant_id,rm.role into rid,role_name from public.orders o join public.restaurant_members rm on rm.restaurant_id=o.restaurant_id
 where o.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if rid is null or role_name not in ('owner','manager') then raise exception 'Management access required';end if;
 if p_employee_id is not null and not exists(select 1 from public.employees where id=p_employee_id and restaurant_id=rid and active) then raise exception 'Invalid employee';end if;
 delete from public.employee_assignments where order_id=p_order_id;
 if p_employee_id is not null then insert into public.employee_assignments(restaurant_id,order_id,employee_id) values(rid,p_order_id,p_employee_id);end if;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_assign_order(uuid,uuid) from public,anon;
grant execute on function public.staff_assign_order(uuid,uuid) to authenticated;

create or replace function public.staff_mark_order_paid(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare o public.orders%rowtype; role_name text;
begin
 select rm.role into role_name from public.restaurant_members rm join public.orders o on o.restaurant_id=rm.restaurant_id
 where o.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if role_name not in ('owner','manager','cashier') then raise exception 'Cashier or management role required';end if;
 select * into o from public.orders where id=p_order_id for update;
 update public.orders set payment_status='paid',updated_at=now() where id=p_order_id;
 update public.payment_records set status='paid',paid_at=now() where order_id=p_order_id and status='pending';
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_mark_order_paid(uuid) from public,anon;
grant execute on function public.staff_mark_order_paid(uuid) to authenticated;

create or replace function public.staff_set_order_priority(p_order_id uuid,p_priority boolean)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare rid uuid; role_name text;
begin
 select o.restaurant_id,rm.role into rid,role_name from public.orders o join public.restaurant_members rm on rm.restaurant_id=o.restaurant_id
 where o.id=p_order_id and rm.user_id=(select auth.uid()) and rm.is_active=true;
 if rid is null or role_name not in ('owner','manager','kitchen') then raise exception 'Not authorized';end if;
 update public.orders set priority=coalesce(p_priority,false),updated_at=now() where id=p_order_id;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.staff_set_order_priority(uuid,boolean) from public,anon;
grant execute on function public.staff_set_order_priority(uuid,boolean) to authenticated;
