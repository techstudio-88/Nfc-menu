revoke all on function public.get_public_menu(text) from public;
grant execute on function public.get_public_menu(text) to anon, service_role;
