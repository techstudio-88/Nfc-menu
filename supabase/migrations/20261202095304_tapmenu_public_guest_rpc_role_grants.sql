-- Public guest RPCs are deliberately callable without an account, but signed-in
-- restaurant users must not inherit these SECURITY DEFINER entry points.
-- Authenticated staff operations remain separately granted to authenticated.
revoke execute on function public.create_public_assistance(text,text,text,text,text) from authenticated;
revoke execute on function public.get_guest_order_status(text) from authenticated;
revoke execute on function public.get_public_asset(uuid,boolean) from authenticated;
revoke execute on function public.get_public_menu(text) from authenticated;
revoke execute on function public.place_guest_order(text,text,jsonb,text,text,text,text,text) from authenticated;
revoke execute on function public.quote_public_coupon(text,text,bigint) from authenticated;
revoke execute on function public.resolve_public_table(text,text,text) from authenticated;
revoke execute on function public.submit_guest_feedback(text,integer,text) from authenticated;

grant execute on function public.create_public_assistance(text,text,text,text,text) to anon, service_role;
grant execute on function public.get_guest_order_status(text) to anon, service_role;
grant execute on function public.get_public_asset(uuid,boolean) to anon, service_role;
grant execute on function public.get_public_menu(text) to anon, service_role;
grant execute on function public.place_guest_order(text,text,jsonb,text,text,text,text,text) to anon, service_role;
grant execute on function public.quote_public_coupon(text,text,bigint) to anon, service_role;
grant execute on function public.resolve_public_table(text,text,text) to anon, service_role;
grant execute on function public.submit_guest_feedback(text,integer,text) to anon, service_role;
