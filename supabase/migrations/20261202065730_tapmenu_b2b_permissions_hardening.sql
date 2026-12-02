-- Phase 1 hardening: restrict writable columns and avoid invoking private admin helpers for anon.
drop policy if exists plans_read_active on public.subscription_plans;
create policy plans_read_active on public.subscription_plans
  for select to anon, authenticated
  using (is_active = true);
create policy plans_admin_read_all on public.subscription_plans
  for select to authenticated
  using ((select tapmenu_private.is_platform_admin()));

revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

revoke update on public.restaurants from authenticated;
grant update (name, legal_name, timezone, currency) on public.restaurants to authenticated;

revoke update on public.restaurant_members from authenticated;
grant update (role, is_active) on public.restaurant_members to authenticated;

drop policy if exists invites_update_owner_or_admin on public.restaurant_invites;
revoke update on public.restaurant_invites from authenticated;

revoke all on public.restaurant_invites from anon;
