create or replace function public.place_guest_order(
 p_slug text, p_client_key text, p_items jsonb, p_payment_method text default 'cash',
 p_table_code text default '', p_language text default 'en', p_notes text default ''
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 r public.restaurants%rowtype; s public.restaurant_settings%rowtype;
 v_order_id uuid; v_public_token text; v_order_no bigint; v_subtotal bigint:=0;
 v_tax bigint:=0; v_total bigint:=0; v_rate integer:=0;
 item jsonb; v_item public.menu_items%rowtype; v_variant public.menu_item_variants%rowtype;
 v_qty integer; v_unit bigint; v_line bigint; v_order_item_id uuid; opt jsonb; v_opt public.customization_options%rowtype;
 v_option_sum bigint;
begin
 if length(coalesce(p_client_key,'')) not between 8 and 120 then raise exception 'Invalid client key'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Invalid order items'; end if;
 if p_payment_method not in ('cash','upi','card') then raise exception 'Unsupported payment method'; end if;
 select * into r from public.restaurants where slug=p_slug and status='active';
 if not found then raise exception 'Restaurant unavailable'; end if;
 select * into s from public.restaurant_settings where restaurant_id=r.id;
 if not coalesce(s.ordering_enabled,true) then raise exception 'Online ordering is disabled'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.id::text,0));
 select * into v_item from public.menu_items where false;
 select id,public_token,order_no,subtotal_paise,tax_paise,total_paise,currency,status
   into v_order_id,v_public_token,v_order_no,v_subtotal,v_tax,v_total
   from public.orders where restaurant_id=r.id and client_key=p_client_key;
 if found then
   return jsonb_build_object('order_id',v_order_id,'order_no',v_order_no,'public_token',v_public_token,
    'subtotal_paise',v_subtotal,'tax_paise',v_tax,'total_paise',v_total,'currency','INR','status','existing');
 end if;
 v_subtotal:=0;
 for item in select value from jsonb_array_elements(p_items) loop
   v_qty:=coalesce((item->>'quantity')::integer,1);
   if v_qty not between 1 and 50 then raise exception 'Invalid item quantity'; end if;
   select * into v_item from public.menu_items where id=(item->>'menu_item_id')::uuid and restaurant_id=r.id and available;
   if not found then raise exception 'Menu item unavailable'; end if;
   v_unit:=v_item.base_price_paise;
   if nullif(item->>'variant_id','') is not null then
     select * into v_variant from public.menu_item_variants where id=(item->>'variant_id')::uuid and item_id=v_item.id and restaurant_id=r.id and available;
     if not found then raise exception 'Selected variant unavailable'; end if;
     v_unit:=v_unit+v_variant.price_delta_paise;
   end if;
   v_option_sum:=0;
   if jsonb_typeof(item->'option_ids')='array' then
    for opt in select value from jsonb_array_elements(item->'option_ids') loop
      select o.* into v_opt from public.customization_options o
       join public.menu_item_customization_groups mg on mg.group_id=o.group_id and mg.item_id=v_item.id
       where o.id=(opt#>>'{}')::uuid and o.restaurant_id=r.id and o.available;
      if not found then raise exception 'Selected customization unavailable for this item'; end if;
      v_option_sum:=v_option_sum+v_opt.price_paise;
    end loop;
   end if;
   v_subtotal:=v_subtotal+(v_unit+v_option_sum)*v_qty;
 end loop;
 v_rate:=coalesce(s.tax_rate_bps,0);
 v_tax:=round(v_subtotal*v_rate/10000.0);
 v_total:=v_subtotal+v_tax;
 v_public_token:=encode(gen_random_bytes(24),'hex');
 select coalesce(max(order_no),0)+1 into v_order_no from public.orders where restaurant_id=r.id;
 insert into public.orders(restaurant_id,order_no,public_token,client_key,status,subtotal_paise,tax_paise,total_paise,
  currency,payment_method,payment_status,table_code,language,notes)
 values(r.id,v_order_no,v_public_token,p_client_key,'placed',v_subtotal,v_tax,v_total,'INR',p_payment_method,'pending',
  left(coalesce(p_table_code,''),40),left(coalesce(p_language,'en'),12),left(coalesce(p_notes,''),1000))
 returning id into v_order_id;
 for item in select value from jsonb_array_elements(p_items) loop
   v_qty:=(item->>'quantity')::integer;
   select * into v_item from public.menu_items where id=(item->>'menu_item_id')::uuid and restaurant_id=r.id and available;
   v_unit:=v_item.base_price_paise;
   if nullif(item->>'variant_id','') is not null then
     select * into v_variant from public.menu_item_variants where id=(item->>'variant_id')::uuid and item_id=v_item.id and restaurant_id=r.id and available;
     v_unit:=v_unit+v_variant.price_delta_paise;
   end if;
   v_option_sum:=0;
   if jsonb_typeof(item->'option_ids')='array' then
    for opt in select value from jsonb_array_elements(item->'option_ids') loop
      select o.* into v_opt from public.customization_options o
       join public.menu_item_customization_groups mg on mg.group_id=o.group_id and mg.item_id=v_item.id
       where o.id=(opt#>>'{}')::uuid and o.restaurant_id=r.id and o.available;
      v_option_sum:=v_option_sum+v_opt.price_paise;
    end loop;
   end if;
   v_unit:=v_unit+v_option_sum; v_line:=v_unit*v_qty;
   insert into public.order_items(order_id,restaurant_id,menu_item_id,name_snapshot,unit_price_paise,quantity,line_total_paise,instructions,station_id,station_name)
   values(v_order_id,r.id,v_item.id,v_item.name,v_unit,v_qty,v_line,left(coalesce(item->>'instructions',''),500),v_item.station_id,
    coalesce((select name from public.kitchen_stations where id=v_item.station_id),''))
   returning id into v_order_item_id;
   if jsonb_typeof(item->'option_ids')='array' then
     for opt in select value from jsonb_array_elements(item->'option_ids') loop
       select o.* into v_opt from public.customization_options o
        join public.menu_item_customization_groups mg on mg.group_id=o.group_id and mg.item_id=v_item.id
        where o.id=(opt#>>'{}')::uuid and o.restaurant_id=r.id and o.available;
       insert into public.order_item_customizations(order_item_id,restaurant_id,option_id,group_name,option_name,action,quantity,price_delta_paise)
       values(v_order_item_id,r.id,v_opt.id,'Customization',v_opt.name,'add',1,v_opt.price_paise);
     end loop;
   end if;
   if v_item.station_id is not null then
    insert into public.kitchen_order_items(restaurant_id,order_id,order_item_id,station_id,status)
    values(r.id,v_order_id,v_order_item_id,v_item.station_id,'placed');
   end if;
 end loop;
 insert into public.order_status_history(order_id,restaurant_id,to_status,actor_name,note)
 values(v_order_id,r.id,'placed','guest','Guest order submitted');
 insert into public.payment_records(restaurant_id,order_id,provider,method,amount_paise,currency,status)
 values(r.id,v_order_id,'manual',p_payment_method,v_total,'INR','pending');
 return jsonb_build_object('order_id',v_order_id,'order_no',v_order_no,'public_token',v_public_token,
  'subtotal_paise',v_subtotal,'tax_paise',v_tax,'total_paise',v_total,'currency','INR','status','placed');
end;
$$;
revoke all on function public.place_guest_order(text,text,jsonb,text,text,text,text) from public;
grant execute on function public.place_guest_order(text,text,jsonb,text,text,text,text) to anon,authenticated;
