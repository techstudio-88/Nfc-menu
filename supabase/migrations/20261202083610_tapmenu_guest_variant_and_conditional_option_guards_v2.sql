do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.place_guest_order(text,text,jsonb,text,text,text,text)'::regprocedure);
 definition:=replace(definition,'v_unit:=v_item.base_price_paise;','v_variant:=null;'||chr(10)||'  v_unit:=v_item.base_price_paise;');
 definition:=replace(definition,
  'if nullif(v_item_json->>''variant_id'','''') is not null then',
  'if nullif(v_item_json->>''variant_id'','''') is null and exists(select 1 from public.menu_item_variants where item_id=v_item.id and restaurant_id=r.id and available) then raise exception ''Please choose a size''; end if;'||chr(10)||'  if nullif(v_item_json->>''variant_id'','''') is not null then');
 definition:=replace(definition,
  'join public.menu_item_customization_groups mg on mg.group_id=o.group_id and mg.item_id=v_item.id and mg.restaurant_id=r.id;',
  'join public.menu_item_customization_groups mg on mg.group_id=o.group_id and mg.item_id=v_item.id and mg.restaurant_id=r.id'||chr(10)||
  '   join public.customization_groups g on g.id=o.group_id and g.restaurant_id=r.id'||chr(10)||
  '   where (coalesce(jsonb_array_length(g.rule->''variantNames''),0)=0 or exists(select 1 from jsonb_array_elements_text(g.rule->''variantNames'') vn where lower(vn)=lower(coalesce(v_variant.name,''''))))'||chr(10)||
  '   and (coalesce(jsonb_array_length(g.rule->''whenOptionIds''),0)=0 or exists(select 1 from jsonb_array_elements_text(g.rule->''whenOptionIds'') required(id) where exists(select 1 from jsonb_array_elements(coalesce(v_item_json->''option_ids'',''[]''::jsonb)) selected where selected.value#>>''{}''=required.id)));');
 definition:=replace(definition,
  'where mg.item_id=v_item.id and mg.restaurant_id=r.id'||chr(10)||'  loop'||chr(10)||'   select count(*) into v_group_count',
  'where mg.item_id=v_item.id and mg.restaurant_id=r.id order by mg.sort'||chr(10)||'  loop'||chr(10)||
  '   if coalesce(jsonb_array_length(v_group.rule->''variantNames''),0)>0 and not exists(select 1 from jsonb_array_elements_text(v_group.rule->''variantNames'') vn where lower(vn)=lower(coalesce(v_variant.name,''''))) then continue; end if;'||chr(10)||
  '   if coalesce(jsonb_array_length(v_group.rule->''whenOptionIds''),0)>0 and not exists(select 1 from jsonb_array_elements_text(v_group.rule->''whenOptionIds'') required(id) where exists(select 1 from jsonb_array_elements(coalesce(v_item_json->''option_ids'',''[]''::jsonb)) selected where selected.value#>>''{}''=required.id)) then continue; end if;'||chr(10)||
  '   select count(*) into v_group_count');
 definition:=replace(definition,'if v_group_count<v_group.min_select or v_group_count>v_group.max_select then',
  'if v_group_count<v_group.min_select or (v_group.max_select>0 and v_group_count>v_group.max_select) then');
 execute definition;
end $$;