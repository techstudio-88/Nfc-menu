create or replace function public.quote_public_coupon(p_slug text,p_code text,p_subtotal bigint)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare c public.coupons%rowtype;
begin
 if p_subtotal<0 then raise exception 'Invalid subtotal'; end if;
 select cp.* into c from public.coupons cp
 join public.restaurants r on r.id=cp.restaurant_id and r.status='active'
 where r.slug=lower(trim(p_slug)) and cp.code=upper(trim(p_code)) and cp.active;
 if not found then return jsonb_build_object('error','That coupon code is not valid.'); end if;
 if c.expires_at is not null and c.expires_at<now() then return jsonb_build_object('error','That coupon has expired.'); end if;
 if c.max_uses is not null and c.used_count>=c.max_uses then return jsonb_build_object('error','That coupon has been fully redeemed.'); end if;
 if p_subtotal<c.min_subtotal_paise then return jsonb_build_object('error','Your order does not reach the coupon minimum.'); end if;
 return jsonb_build_object('code',c.code,'kind',c.kind,'value',c.value,'min_subtotal_paise',c.min_subtotal_paise);
end;
$function$;
revoke all on function public.quote_public_coupon(text,text,bigint) from public;
grant execute on function public.quote_public_coupon(text,text,bigint) to anon,authenticated,service_role;
