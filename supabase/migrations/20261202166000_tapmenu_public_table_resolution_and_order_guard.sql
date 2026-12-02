create or replace function public.resolve_public_table(p_slug text,p_table_code text default null,p_card_token text default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare rid uuid; tid uuid; tcode text; bid uuid;
begin
 select id into rid from public.restaurants where slug=p_slug and status='active';
 if rid is null then return jsonb_build_object('status','restaurant_unavailable'); end if;
 if nullif(p_card_token,'') is not null then
  select nc.table_id into tid from public.nfc_cards nc where nc.restaurant_id=rid and nc.token=p_card_token and nc.active;
  if tid is null then return jsonb_build_object('status','card_inactive'); end if;
 else
  select tb.id into tid from public.tables tb where tb.restaurant_id=rid and tb.code=p_table_code and tb.active;
 end if;
 if tid is null then return jsonb_build_object('status','not_found'); end if;
 select tb.code,tb.branch_id into tcode,bid from public.tables tb join public.branches b on b.id=tb.branch_id
 where tb.id=tid and tb.active and b.active;
 if tcode is null then return jsonb_build_object('status','not_found'); end if;
 return jsonb_build_object('status','ok','table_id',tid,'branch_id',bid,'code',tcode);
end;
$$;
revoke all on function public.resolve_public_table(text,text,text) from public;
grant execute on function public.resolve_public_table(text,text,text) to anon,authenticated;

create or replace function tapmenu_private.validate_order_table()
returns trigger language plpgsql security definer set search_path=''
as $$
declare t jsonb;
begin
 if coalesce(new.table_code,'')='' then
  return new;
 end if;
 select public.resolve_public_table(
  (select slug from public.restaurants where id=new.restaurant_id),
  new.table_code,null
 ) into t;
 if t->>'status'<>'ok' then raise exception 'Invalid or inactive restaurant table'; end if;
 new.table_id:=(t->>'table_id')::uuid;
 new.branch_id:=(t->>'branch_id')::uuid;
 return new;
end;
$$;
drop trigger if exists validate_order_table_before_insert on public.orders;
create trigger validate_order_table_before_insert before insert on public.orders
for each row execute function tapmenu_private.validate_order_table();
