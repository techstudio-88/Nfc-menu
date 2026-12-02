do $tapmenu_fk$
declare
  fk record;
  col_list text;
  index_name text;
begin
  for fk in
    select c.conname,c.conrelid,c.conkey
    from pg_constraint c
    join pg_class t on t.oid=c.conrelid
    join pg_namespace n on n.oid=t.relnamespace
    where c.contype='f' and n.nspname='public'
  loop
    if not exists (
      select 1 from pg_index i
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
      select left('idx_fk_' || t.relname || '_' || fk.conname,63)
        into index_name from pg_class t where t.oid=fk.conrelid;
      execute format('create index if not exists %I on %s (%s)',index_name,fk.conrelid::regclass,col_list);
    end if;
  end loop;
end;
$tapmenu_fk$;
