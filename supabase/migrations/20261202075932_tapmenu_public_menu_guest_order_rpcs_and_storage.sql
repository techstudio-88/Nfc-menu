-- Safe public catalog and guest-order RPCs. No direct anon DML is granted on orders.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('tapmenu-assets','tapmenu-assets',false,15728640,array['image/jpeg','image/png','image/webp','image/avif','model/gltf-binary','model/gltf+json'])
on conflict (id) do update set public=false,file_size_limit=15728640,
 allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists tapmenu_assets_member_read on storage.objects;
create policy tapmenu_assets_member_read on storage.objects for select to authenticated
using (bucket_id='tapmenu-assets' and tapmenu_private.is_restaurant_member(((storage.foldername(name))[1])::uuid));
drop policy if exists tapmenu_assets_member_insert on storage.objects;
create policy tapmenu_assets_member_insert on storage.objects for insert to authenticated
with check (bucket_id='tapmenu-assets' and tapmenu_private.is_restaurant_member(((storage.foldername(name))[1])::uuid));
drop policy if exists tapmenu_assets_member_update on storage.objects;
create policy tapmenu_assets_member_update on storage.objects for update to authenticated
using (bucket_id='tapmenu-assets' and tapmenu_private.is_restaurant_member(((storage.foldername(name))[1])::uuid))
with check (bucket_id='tapmenu-assets' and tapmenu_private.is_restaurant_member(((storage.foldername(name))[1])::uuid));
drop policy if exists tapmenu_assets_member_delete on storage.objects;
create policy tapmenu_assets_member_delete on storage.objects for delete to authenticated
using (bucket_id='tapmenu-assets' and tapmenu_private.is_restaurant_member(((storage.foldername(name))[1])::uuid));

create or replace function public.get_public_menu(p_slug text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare r public.restaurants%rowtype; result jsonb;
begin
 select * into r from public.restaurants where slug=p_slug and status='active';
 if not found then return null; end if;
 select jsonb_build_object(
   'restaurant',jsonb_build_object('id',r.id,'slug',r.slug,'name',r.name,'tagline',r.tagline,
    'logo_asset_id',r.logo_asset_id,'cover_asset_id',r.cover_asset_id,'primary_color',r.primary_color,
    'accent_color',r.accent_color,'theme',r.theme,'default_language',r.default_language,'languages',r.languages),
   'settings',(select jsonb_build_object('currency',s.currency,'timezone',s.timezone,'tax_rate_bps',s.tax_rate_bps,
    'tax_label',s.tax_label,'service_charge_bps',s.service_charge_bps,'ordering_enabled',s.ordering_enabled,
    'payment_methods',s.payment_methods) from public.restaurant_settings s where s.restaurant_id=r.id),
   'categories',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.id,'name',c.name,'description',c.description,'translations',c.translations,'sort',c.sort,
      'items',(select coalesce(jsonb_agg(jsonb_build_object(
       'id',i.id,'name',i.name,'description',i.description,'translations',i.translations,'ingredients',i.ingredients,
       'base_price_paise',i.base_price_paise,'image_url',i.image_url,'visual',i.visual,'featured',i.featured,
       'prep_minutes',i.prep_minutes,'variants',(select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'price_delta_paise',v.price_delta_paise,'is_default',v.is_default) order by v.sort),'[]'::jsonb) from public.menu_item_variants v where v.item_id=i.id and v.available),
       'customization_groups',(select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'kind',g.kind,'min_select',g.min_select,'max_select',g.max_select,'allow_quantity',g.allow_quantity,
         'options',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'price_paise',o.price_paise,'price_by_size',o.price_by_size,'is_default',o.is_default,'layer',o.layer) order by o.sort),'[]'::jsonb) from public.customization_options o where o.group_id=g.id and o.available)
       ) order by mg.sort),'[]'::jsonb) from public.menu_item_customization_groups mg join public.customization_groups g on g.id=mg.group_id where mg.item_id=i.id)
      ) order by i.sort),'[]'::jsonb) from public.menu_items i where i.category_id=c.id and i.available
      )
    ) order by c.sort),'[]'::jsonb) from public.menu_categories c where c.restaurant_id=r.id and c.active
   )
 ) into result;
 return result;
end;
$$;
revoke all on function public.get_public_menu(text) from public;
grant execute on function public.get_public_menu(text) to anon,authenticated;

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
 v_option_sum bigint; v_station uuid;
begin
 if length(coalesce(p_client_key,'')) not between 8 and 120 then raise exception 'Invalid client key'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Invalid order items'; end if;
 if p_payment_method not in ('cash','upi','card') then raise exception 'Unsupported payment method'; end if;
 select * into r from public.restaurants where slug=p_slug and status='active';
 if not found then raise exception 'Restaurant unavailable'; end if;
 select * into s from public.restaurant_settings where restaurant_id=r.id;
 if not coalesce(s.ordering_enabled,true) then raise exception 'Online ordering is disabled'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.id::text,0));
 select coalesce(max(order_no),0)+1 into v_order_no from public.orders where restaurant_id=r.id;
 v_public_token:=encode(gen_random_bytes(24),'hex');
 -- Validate and calculate every line from canonical database prices, never client totals.
 for item in select value from jsonb_array_elements(p_items) loop
   v_qty:=greatest(1,least(50,coalesce((item->>'quantity')::integer,1)));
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
      select * into v_opt from public.customization_options where id=(opt#>>'{}')::uuid and restaurant_id=r.id and available;
      if not found then raise exception 'Selected customization unavailable'; end if;
      v_option_sum:=v_option_sum+v_opt.price_paise;
    end loop;
   end if;
   v_unit:=greatest(0,v_unit+v_option_sum);
   v_line:=v_unit*v_qty;
   v_subtotal:=v_subtotal+v_line;
 end loop;
 v_rate:=coalesce(s.tax_rate_bps,0);
 v_tax:=round(v_subtotal*v_rate/10000.0);
 v_total:=v_subtotal+v_tax;
 insert into public.orders(restaurant_id,order_no,public_token,client_key,status,subtotal_paise,tax_paise,total_paise,
  currency,payment_method,payment_status,table_code,language,notes)
 values(r.id,v_order_no,v_public_token,p_client_key,'placed',v_subtotal,v_tax,v_total,'INR',p_payment_method,'pending',
  left(coalesce(p_table_code,''),40),left(coalesce(p_language,'en'),12),left(coalesce(p_notes,''),1000))
 returning id into v_order_id;
 for item in select value from jsonb_array_elements(p_items) loop
   v_qty:=greatest(1,least(50,coalesce((item->>'quantity')::integer,1)));
   select * into v_item from public.menu_items where id=(item->>'menu_item_id')::uuid and restaurant_id=r.id and available;
   v_unit:=v_item.base_price_paise;
   if nullif(item->>'variant_id','') is not null then
     select * into v_variant from public.menu_item_variants where id=(item->>'variant_id')::uuid and item_id=v_item.id and restaurant_id=r.id and available;
     v_unit:=v_unit+v_variant.price_delta_paise;
   end if;
   v_option_sum:=0;
   if jsonb_typeof(item->'option_ids')='array' then
    for opt in select value from jsonb_array_elements(item->'option_ids') loop
      select * into v_opt from public.customization_options where id=(opt#>>'{}')::uuid and restaurant_id=r.id and available;
      v_option_sum:=v_option_sum+v_opt.price_paise;
      insert into public.order_item_customizations(order_item_id,restaurant_id,option_id,group_name,option_name,action,quantity,price_delta_paise)
      values(null,r.id,v_opt.id,'Customization',v_opt.name,'add',1,v_opt.price_paise);
    end loop;
   end if;
   v_unit:=greatest(0,v_unit+v_option_sum); v_line:=v_unit*v_qty;
   insert into public.order_items(order_id,restaurant_id,menu_item_id,name_snapshot,unit_price_paise,quantity,line_total_paise,instructions,station_id,station_name)
   values(v_order_id,r.id,v_item.id,v_item.name,v_unit,v_qty,v_line,left(coalesce(item->>'instructions',''),500),v_item.station_id,coalesce((select name from public.kitchen_stations where id=v_item.station_id),''))
   returning id into v_order_item_id;
   if jsonb_typeof(item->'option_ids')='array' then
     for opt in select value from jsonb_array_elements(item->'option_ids') loop
       select * into v_opt from public.customization_options where id=(opt#>>'{}')::uuid and restaurant_id=r.id and available;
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

-- Avoid leaking cross-tenant order data through public tokens: customer status is exposed
-- only through a narrow RPC returning a fixed allowlist of fields.
create or replace function public.get_guest_order_status(p_public_token text)
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object('order_no',o.order_no,'status',o.status,'payment_status',o.payment_status,
  'total_paise',o.total_paise,'currency',o.currency,'created_at',o.created_at,
  'items',(select coalesce(jsonb_agg(jsonb_build_object('name',oi.name_snapshot,'quantity',oi.quantity,'status',coalesce((select max(k.status) from public.kitchen_order_items k where k.order_item_id=oi.id),'placed'))),'[]'::jsonb) from public.order_items oi where oi.order_id=o.id))
 from public.orders o where o.public_token=p_public_token
$$;
revoke all on function public.get_guest_order_status(text) from public;
grant execute on function public.get_guest_order_status(text) to anon,authenticated;
