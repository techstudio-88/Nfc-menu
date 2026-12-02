do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.get_public_menu(text)'::regprocedure);
 definition:=replace(definition,'''available_from'',c.available_from','''available_from'',case when c.available_from is null then null else to_char(c.available_from,''HH24:MI'') end');
 definition:=replace(definition,'''available_to'',c.available_to','''available_to'',case when c.available_to is null then null else to_char(c.available_to,''HH24:MI'') end');
 definition:=replace(definition,'''available_from'',i.available_from','''available_from'',case when i.available_from is null then null else to_char(i.available_from,''HH24:MI'') end');
 definition:=replace(definition,'''available_to'',i.available_to','''available_to'',case when i.available_to is null then null else to_char(i.available_to,''HH24:MI'') end');
 execute definition;
end $$;