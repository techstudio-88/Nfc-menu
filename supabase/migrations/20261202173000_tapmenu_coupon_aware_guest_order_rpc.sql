create or replace function public.place_guest_order(
 p_slug text,p_client_key text,p_items jsonb,p_payment_method text default 'cash',
 p_table_code text default '',p_language text default 'en',p_notes text default '',p_coupon_code text default null
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 result jsonb;
 o public.orders%rowtype;
 c public.coupons%rowtype;
 s public.restaurant_settings%rowtype;
 v_code text:=upper(trim(coalesce(p_coupon_code,'')));
 v_coupon_discount bigint:=0;
 v_discount bigint:=0;
 v_tax bigint:=0;
 v_service bigint:=0;
 v_fees bigint:=0;
 v_total bigint:=0;
begin
 result:=public.place_guest_order(p_slug,p_client_key,p_items,p_payment_method,p_table_code,p_language,p_notes);
 select * into o from public.orders where id=(result->>'order_id')::uuid for update;
 if not found then raise exception 'Order was not created'; end if;

 if result->>'status'='existing' then
  if v_code<>'' and coalesce(o.coupon_code,'')<>v_code then
   raise exception 'This order key was already used with a different coupon';
  end if;
  return jsonb_build_object('order_id',o.id,'order_no',o.order_no,'public_token',o.public_token,
   'subtotal_paise',o.subtotal_paise,'discount_paise',o.discount_paise,'tax_paise',o.tax_paise,
   'service_charge_paise',o.service_charge_paise,'fees_paise',o.fees_paise,'total_paise',o.total_paise,
   'currency',o.currency,'status','existing','coupon_code',o.coupon_code);
 end if;

 if v_code<>'' then
  select * into c from public.coupons where restaurant_id=o.restaurant_id and code=v_code and active for update;
  if not found then raise exception 'That coupon code is not valid'; end if;
  if c.expires_at is not null and c.expires_at<now() then raise exception 'That coupon has expired'; end if;
  if c.max_uses is not null and c.used_count>=c.max_uses then raise exception 'That coupon has been fully redeemed'; end if;
  if o.subtotal_paise<c.min_subtotal_paise then raise exception 'Your order does not reach the coupon minimum'; end if;
  v_coupon_discount:=case when c.kind='percent' then round(o.subtotal_paise*c.value/10000.0) else c.value end;
  v_discount:=least(o.subtotal_paise,o.discount_paise+greatest(0,v_coupon_discount));
  update public.coupons set used_count=used_count+1 where id=c.id;
 else
  v_discount:=o.discount_paise;
 end if;

 select * into s from public.restaurant_settings where restaurant_id=o.restaurant_id;
 v_tax:=round(greatest(0,o.subtotal_paise-v_discount)*coalesce(s.tax_rate_bps,0)/10000.0);
 v_service:=round(greatest(0,o.subtotal_paise-v_discount)*coalesce(s.service_charge_bps,0)/10000.0);
 v_fees:=coalesce(s.fee_paise,0);
 v_total:=greatest(0,o.subtotal_paise-v_discount)+v_tax+v_service+v_fees;

 update public.orders set discount_paise=v_discount,tax_paise=v_tax,service_charge_paise=v_service,
  fees_paise=v_fees,total_paise=v_total,coupon_code=case when v_code='' then null else v_code end,updated_at=now()
 where id=o.id;
 update public.payment_records set amount_paise=v_total where order_id=o.id;
 return jsonb_build_object('order_id',o.id,'order_no',o.order_no,'public_token',o.public_token,
  'subtotal_paise',o.subtotal_paise,'discount_paise',v_discount,'tax_paise',v_tax,
  'service_charge_paise',v_service,'fees_paise',v_fees,'total_paise',v_total,
  'currency',o.currency,'status',o.status,'coupon_code',case when v_code='' then null else v_code end);
end;
$function$;

revoke all on function public.place_guest_order(text,text,jsonb,text,text,text,text) from public,anon,authenticated;
grant execute on function public.place_guest_order(text,text,jsonb,text,text,text,text) to service_role;
revoke all on function public.place_guest_order(text,text,jsonb,text,text,text,text,text) from public;
grant execute on function public.place_guest_order(text,text,jsonb,text,text,text,text,text) to anon,authenticated,service_role;
