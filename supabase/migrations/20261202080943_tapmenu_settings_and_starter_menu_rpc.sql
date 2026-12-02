alter table public.restaurant_settings add column if not exists online_provider text not null default 'manual';
alter table public.restaurant_settings add column if not exists new_order_sound text not null default 'chime';

create or replace function public.seed_starter_menu(p_restaurant_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare station_id uuid; cat_id uuid; n integer;
begin
 if not tapmenu_private.is_restaurant_manager(p_restaurant_id) then raise exception 'Owner or manager role required'; end if;
 select id into station_id from public.kitchen_stations where restaurant_id=p_restaurant_id and active order by sort limit 1;
 if station_id is null then
  insert into public.kitchen_stations(restaurant_id,name,sort) values(p_restaurant_id,'Kitchen',0) returning id into station_id;
 end if;
 if exists(select 1 from public.menu_categories where restaurant_id=p_restaurant_id) then
  return jsonb_build_object('ok',true,'created',false,'message','Menu already contains categories');
 end if;
 insert into public.menu_categories(restaurant_id,name,description,station_id,sort) values
 (p_restaurant_id,'Starters','Small plates to begin',station_id,0),
 (p_restaurant_id,'Main Course','House favourites',station_id,1),
 (p_restaurant_id,'Drinks','Refreshing beverages',station_id,2);
 select id into cat_id from public.menu_categories where restaurant_id=p_restaurant_id and name='Starters';
 insert into public.menu_items(restaurant_id,category_id,name,description,base_price_paise,visual,station_id,featured,sort) values
 (p_restaurant_id,cat_id,'Paneer Tikka','Char-grilled paneer with spices',24900,'generic',station_id,true,0),
 (p_restaurant_id,cat_id,'Veg Spring Rolls','Crispy rolls with seasonal vegetables',15900,'generic',station_id,false,1);
 select id into cat_id from public.menu_categories where restaurant_id=p_restaurant_id and name='Main Course';
 insert into public.menu_items(restaurant_id,category_id,name,description,base_price_paise,visual,station_id,featured,sort) values
 (p_restaurant_id,cat_id,'Paneer Butter Masala','Paneer in a creamy tomato gravy',29900,'generic',station_id,true,0),
 (p_restaurant_id,cat_id,'Dal Tadka','Yellow lentils tempered with spices',19900,'generic',station_id,false,1);
 select id into cat_id from public.menu_categories where restaurant_id=p_restaurant_id and name='Drinks';
 insert into public.menu_items(restaurant_id,category_id,name,description,base_price_paise,visual,station_id,featured,sort) values
 (p_restaurant_id,cat_id,'Masala Chaas','Chilled spiced buttermilk',7900,'drink',station_id,false,0),
 (p_restaurant_id,cat_id,'Fresh Lime Soda','Fresh lime with soda',9900,'drink',station_id,false,1);
 select count(*) into n from public.menu_items where restaurant_id=p_restaurant_id;
 return jsonb_build_object('ok',true,'created',true,'items',n);
end;
$$;
revoke all on function public.seed_starter_menu(uuid) from public,anon;
grant execute on function public.seed_starter_menu(uuid) to authenticated;
