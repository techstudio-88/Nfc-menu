do $$
declare definition text;
begin
 definition:=pg_get_functiondef('public.place_guest_order(text,text,jsonb,text,text,text,text)'::regprocedure);
 if position('-- First pass: validate every item' in definition)=0 then
  raise exception 'Expected guest-order validation marker not found';
 end if;
 definition:=replace(definition,'-- First pass: validate every item and every option before writing any order rows.',
  'v_subtotal:=0; v_tax:=0; v_total:=0;\n -- First pass: validate every item and every option before writing any order rows.');
 execute definition;
end $$;