do $$
declare
  fk record;
  col_list text;
  index_name text;
begin
  for fk in
    select c.oid,c.conname,c.conrelid,c.conkey
    from pg_constraint c
    where c.contype='f'
      and c.connamespace='public'::regnamespace
      and c.conrelid::regclass::text like 'public.%'
  loop
    if not exists (
      select 1
      from pg_index i
      where i.indrelid=fk.conrelid
        and i.indisvalid and i.indisready and i.indpred is null
        and i.indnkeyatts >= cardinality(fk.conkey)
        and (
          select array_agg(x.attnum::smallint order by x.ord)
          from unnest(i.indkey::smallint[]) with ordinality x(attnum,ord)
          where x.ord <= cardinality(fk.conkey)
        ) = fk.conkey
    ) then
      select string_agg(format('%I',a.attname),', ' order by k.ord)
        into col_list
      from unnest(fk.conkey) with ordinality k(attnum,ord)
      join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=k.attnum;
      index_name := left('idx_fk_' || replace(fk.conrelid::regclass::text,'.','_') || '_' || fk.conname, 63);
      execute format('create index if not exists %I on %s (%s)',index_name,fk.conrelid::regclass,col_list);
    end if;
  end loop;
end $$;

drop policy if exists employees_manager_update on public.employees;
drop policy if exists employees_self_update_duty on public.employees;
create policy employees_manager_or_self_duty_update
on public.employees
for update to authenticated
using (
  tapmenu_private.is_restaurant_manager(restaurant_id)
  or (user_id=(select auth.uid()) and tapmenu_private.is_restaurant_member(restaurant_id))
)
with check (
  tapmenu_private.is_restaurant_manager(restaurant_id)
  or (user_id=(select auth.uid()) and tapmenu_private.is_restaurant_member(restaurant_id))
);
