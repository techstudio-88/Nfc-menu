do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.place_guest_order(text,text,jsonb,text,text,text,text)'::regprocedure);
 definition:=replace(definition,'sum(o.price_paise)','sum(coalesce((o.price_by_size->>lower(coalesce(v_variant.name,'''')))::bigint,o.price_paise))');
 definition:=replace(definition,
  'insert into public.order_item_customizations(order_item_id,restaurant_id,option_id,group_name,option_name,action,quantity,price_delta_paise)'||chr(10)||
  '    values(v_order_item_id,r.id,v_option.id,'||chr(10)||
  '     coalesce((select name from public.customization_groups where id=v_option.group_id),''Customization''),'||chr(10)||
  '     v_option.name,''add'',1,v_option.price_paise);',
  'select * into v_group from public.customization_groups where id=v_option.group_id and restaurant_id=r.id;'||chr(10)||
  '    insert into public.order_item_customizations(order_item_id,restaurant_id,option_id,group_name,option_name,action,quantity,price_delta_paise)'||chr(10)||
  '    values(v_order_item_id,r.id,v_option.id,coalesce(v_group.name,''Customization''),v_option.name,coalesce(v_group.kind,''add''),1,coalesce((v_option.price_by_size->>lower(coalesce(v_variant.name,'''')))::bigint,v_option.price_paise));');
 execute definition;
end $$;