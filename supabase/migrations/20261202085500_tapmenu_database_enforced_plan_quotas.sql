-- Enforce subscription quotas in PostgreSQL so direct PostgREST writes cannot bypass API checks.
create or replace function tapmenu_private.enforce_restaurant_plan_limit()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
 v_key text;
 v_limits jsonb;
 v_max integer;
 v_count bigint;
begin
 v_key:=case tg_table_name
  when 'branches' then 'maxBranches'
  when 'tables' then 'maxTables'
  when 'menu_items' then 'maxMenuItems'
  when 'employees' then 'maxEmployees'
  else null
 end;
 if v_key is null then return new; end if;
 select sp.limits into v_limits
 from public.subscriptions s
 join public.subscription_plans sp on sp.id=s.plan_id
 where s.restaurant_id=new.restaurant_id
 order by s.created_at desc limit 1;
 if v_limits is null then
  select sp.limits into v_limits
  from public.restaurants r
  join public.subscription_plans sp on sp.id=r.plan_id
  where r.id=new.restaurant_id;
 end if;
 v_max:=coalesce((v_limits->>v_key)::integer,0);
 if v_max<=0 then return new; end if;
 execute format('select count(*) from public.%I where restaurant_id=$1',tg_table_name)
 into v_count using new.restaurant_id;
 if v_count>=v_max then
  raise exception 'Plan limit reached: % allows up to % %',coalesce(v_key,'resource'),v_max,tg_table_name
   using errcode='P0001';
 end if;
 return new;
end;
$$;
revoke all on function tapmenu_private.enforce_restaurant_plan_limit() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['branches','tables','menu_items','employees'] loop
  execute format('drop trigger if exists enforce_restaurant_plan_limit on public.%I',t);
  execute format('create trigger enforce_restaurant_plan_limit before insert on public.%I for each row execute function tapmenu_private.enforce_restaurant_plan_limit()',t);
 end loop;
end $$;