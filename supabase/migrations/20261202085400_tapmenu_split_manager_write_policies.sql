-- Avoid redundant permissive SELECT policies: management writes are separate from member reads.
do $$
declare p record; base text;
begin
 for p in
  select tablename,policyname from pg_policies
  where schemaname='public' and cmd='ALL' and policyname like '%\_manager\_write' escape '\'
 loop
  base:=p.tablename;
  execute format('drop policy %I on public.%I',p.policyname,base);
  execute format('create policy %I on public.%I for insert to authenticated with check (tapmenu_private.is_restaurant_manager(restaurant_id))',base||'_manager_insert',base);
  execute format('create policy %I on public.%I for update to authenticated using (tapmenu_private.is_restaurant_manager(restaurant_id)) with check (tapmenu_private.is_restaurant_manager(restaurant_id))',base||'_manager_update',base);
  execute format('create policy %I on public.%I for delete to authenticated using (tapmenu_private.is_restaurant_manager(restaurant_id))',base||'_manager_delete',base);
 end loop;
end $$;