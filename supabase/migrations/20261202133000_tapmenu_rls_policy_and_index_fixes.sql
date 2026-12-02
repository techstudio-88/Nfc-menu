-- Phase 1 final hardening: separate anon/authenticated plan visibility and index FK paths.
drop policy if exists plans_read_active on public.subscription_plans;
drop policy if exists plans_admin_read_all on public.subscription_plans;
create policy plans_read_active_anon on public.subscription_plans
  for select to anon
  using (is_active = true);
create policy plans_read_active_or_admin on public.subscription_plans
  for select to authenticated
  using (is_active = true or (select tapmenu_private.is_platform_admin()));

drop policy if exists owner_add_staff_or_admin on public.restaurant_members;
create policy owner_add_staff_or_admin on public.restaurant_members
  for insert to authenticated
  with check (
    (select tapmenu_private.is_platform_admin())
    or (
      role <> 'owner'
      and (select tapmenu_private.is_restaurant_owner(restaurant_id))
    )
  );

create index if not exists restaurants_primary_owner_idx
  on public.restaurants(primary_owner_user_id);
create index if not exists restaurants_plan_idx
  on public.restaurants(plan_id);
create index if not exists subscriptions_plan_idx
  on public.subscriptions(plan_id);
create index if not exists restaurant_invites_invited_by_idx
  on public.restaurant_invites(invited_by);
create index if not exists platform_audit_logs_actor_idx
  on public.platform_audit_logs(actor_user_id);
create index if not exists platform_admins_created_by_idx
  on tapmenu_private.platform_admins(created_by);
