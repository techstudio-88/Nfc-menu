create unique index if not exists customer_feedback_order_unique on public.customer_feedback(order_id) where order_id is not null;

create or replace function public.get_guest_order_status(p_public_token text)
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object(
  'order',jsonb_build_object('id',o.id,'order_no',o.order_no,'status',o.status,'payment_status',o.payment_status,
   'total_paise',o.total_paise,'currency',o.currency,'payment_method',o.payment_method,'table_code',o.table_code,
   'notes',o.notes,'created_at',o.created_at,'updated_at',o.updated_at,'public_token',o.public_token,
   'items',(select coalesce(jsonb_agg(jsonb_build_object('id',oi.id,'name',oi.name_snapshot,'quantity',oi.quantity,
    'unit_price_paise',oi.unit_price_paise,'line_total_paise',oi.line_total_paise,'instructions',oi.instructions,
    'status',coalesce((select max(k.status) from public.kitchen_order_items k where k.order_item_id=oi.id),'placed'))),'[]'::jsonb)
    from public.order_items oi where oi.order_id=o.id)),
  'feedback',(select jsonb_build_object('rating',f.rating,'comment',f.comment) from public.customer_feedback f where f.order_id=o.id limit 1),
  'restaurant',(select jsonb_build_object('name',r.name,'slug',r.slug,'primary_color',r.primary_color,
   'accent_color',r.accent_color,'logo_asset_id',r.logo_asset_id) from public.restaurants r where r.id=o.restaurant_id)
 )
 from public.orders o where o.public_token=p_public_token
$$;
revoke all on function public.get_guest_order_status(text) from public;
grant execute on function public.get_guest_order_status(text) to anon,authenticated;

create or replace function public.submit_guest_feedback(p_public_token text,p_rating integer,p_comment text default '')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare oid uuid; rid uuid;
begin
 if p_rating not between 1 and 5 then raise exception 'Rating must be between 1 and 5'; end if;
 select id,restaurant_id into oid,rid from public.orders where public_token=p_public_token;
 if oid is null then raise exception 'Order not found'; end if;
 insert into public.customer_feedback(restaurant_id,order_id,rating,comment)
 values(rid,oid,p_rating,left(coalesce(p_comment,''),500));
 return jsonb_build_object('ok',true);
exception when unique_violation then
 raise exception 'Feedback has already been submitted';
end;
$$;
revoke all on function public.submit_guest_feedback(text,integer,text) from public;
grant execute on function public.submit_guest_feedback(text,integer,text) to anon,authenticated;
