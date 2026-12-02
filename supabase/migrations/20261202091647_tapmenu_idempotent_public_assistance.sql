-- Keep at most one open customer-assistance request per table. This makes
-- the public RPC idempotent under retries and prevents notification flooding.
create unique index if not exists assistance_one_open_per_table
on public.assistance_requests(restaurant_id,table_id)
where status='open';

create or replace function public.create_public_assistance(
 p_slug text,p_table_code text,p_card_token text,p_kind text,p_message text default ''
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare t jsonb; rid uuid; tid uuid; code text; aid uuid; duplicate_request boolean:=false;
begin
 t:=public.resolve_public_table(p_slug,p_table_code,p_card_token);
 if t->>'status'<>'ok' then raise exception 'Invalid restaurant table'; end if;
 tid:=(t->>'table_id')::uuid; code:=t->>'code';
 select restaurant_id into rid from public.tables where id=tid;
 if coalesce(p_kind,'waiter') not in ('waiter','bill','water','help','payment') then p_kind:='waiter'; end if;
 insert into public.assistance_requests(restaurant_id,table_id,table_code,kind,message)
 values(rid,tid,code,coalesce(p_kind,'waiter'),left(coalesce(p_message,''),500))
 on conflict (restaurant_id,table_id) where status='open' do nothing
 returning id into aid;
 if aid is null then
  select id into aid from public.assistance_requests
   where restaurant_id=rid and table_id=tid and status='open'
   order by created_at desc limit 1;
  duplicate_request:=true;
 else
  insert into public.notifications(restaurant_id,target_type,type,title,body)
  values(rid,'owner','assist','Customer needs assistance','Table '||code||' requested '||coalesce(p_kind,'waiter'));
 end if;
 return jsonb_build_object('ok',true,'id',aid,'duplicate',duplicate_request);
end;
$$;

revoke all on function public.create_public_assistance(text,text,text,text,text) from public;
grant execute on function public.create_public_assistance(text,text,text,text,text) to anon, authenticated, service_role;
