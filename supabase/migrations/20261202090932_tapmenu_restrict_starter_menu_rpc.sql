-- This RPC is not used by the client. Tenant onboarding seeds its menu in the trusted
-- platform-admin Edge Function, so do not expose this SECURITY DEFINER helper to
-- arbitrary authenticated sessions.
revoke execute on function public.seed_starter_menu(uuid) from public, anon, authenticated;
grant execute on function public.seed_starter_menu(uuid) to service_role;
