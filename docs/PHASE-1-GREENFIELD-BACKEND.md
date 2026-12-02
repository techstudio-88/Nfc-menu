# TapMenu greenfield backend — Phase 1

## Backend architecture

TapMenu is using a new Supabase backend for this project. The operational schema was created in the linked Supabase project in `ap-south-1`; it is not an import of the previous application database.

- Supabase Auth is the credential and session authority. Next.js uses `@supabase/ssr`, secure HTTP-only auth cookies, `auth.getUser()`, and the `get_my_tapmenu_context()` RPC.
- PostgreSQL is the source of truth for tenant identity, membership, roles, subscriptions, menus, orders, kitchen workflows, payments, inventory, and audit history.
- Row Level Security is enabled across the operational tables. Tenant membership is derived from `auth.uid()`; callers cannot choose another tenant by sending a restaurant ID. Membership helpers reject disabled profiles and suspended restaurants. Column-level grants prevent owners from changing plan/status/owner identity, profile disablement, membership provisioning or employee identity.
- High-risk writes are implemented as narrowly scoped database RPCs or trusted Supabase Edge Functions. Kitchen queue changes and payment settlement are RPC-only; staff can directly update only their own on-duty flag.
- Storage bucket `tapmenu-assets` is private. Tenant uploads use tenant-folder policies; public menu media receives signed URLs only when the asset is referenced by an active restaurant menu.
- Vercel preview receives only the Supabase URL and publishable key. No service-role key is exposed to the browser.

## Operational data domains

The greenfield schema includes restaurant profiles, plans and subscriptions, branches, tables, NFC cards, kitchen stations, menu categories/items/variants/customizations, food assets, orders and item snapshots, kitchen tickets, status history, employees and assignments, notifications, assistance requests, payment records, coupons, feedback, support requests, workspace access requests, inventory, and recipe costing.

## Authentication and roles

- Platform Admin is provisioned once through the private `tapmenu_private.bootstrap_platform_admin(uuid,text)` function. It is service-role-only and rejects a second bootstrap.
- Restaurant Owner is created by approving a workspace access request in the platform-admin Edge Function.
- Owner-managed staff are created by the `tapmenu-invite-staff` Edge Function. The function verifies the signed-in owner and the target tenant before creating Auth, membership, and employee records.
- Owner/Manager, Kitchen, Waiter, and Cashier authorization is enforced in the server layer and again in database RLS/RPCs.
- Database insert triggers enforce plan quotas for branches, tables, menu items, and employees; API-level checks provide earlier, friendlier errors.

## Supabase Edge Functions

The following functions are deployed with JWT verification enabled:

- `tapmenu-platform-admin`: workspace request approval, restaurant status, subscription plans, support, payments, and platform configuration.
- `tapmenu-invite-staff`: tenant-scoped staff creation, listing, updates, deactivation, and removal.

Both functions verify the authenticated user and enforce platform-admin or restaurant-owner authority inside the function. The service-role key stays inside Supabase.

## Preview environment

Vercel Preview branch `phase-1-secure-b2b-foundation` has:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Production environment variables and production deployment were left untouched.

Optional features remain disabled until their secrets/providers are intentionally configured:
- External aggregator webhooks require `INTEGRATION_WEBHOOK_SECRET`; the current Next.js integration route also requires `SUPABASE_SERVICE_ROLE_KEY` and fails closed when absent.
- Online gateway checkout is explicitly disabled; cash and UPI/manual collection are available.
- AI summaries require a configured AI provider key.

## Verification performed

- Applied and reconciled the greenfield migrations against the linked Supabase project.
- Transactional SQL integration test covers tenant context, cross-tenant and disabled-user RLS isolation, guest ordering, coupon totals and idempotency, invalid table/payment rejection, guest tracking, idempotent assistance, kitchen/waiter/cashier role boundaries, protected column grants, staff order transitions and database-enforced trial-plan branch quota. Test fixtures roll back.
- Supabase Edge Functions are deployed and active.
- GitHub Actions Phase 1 verification passed after the Supabase route typing fixes. Further commits are re-running CI.
- Vercel Preview build has had TypeScript build failures corrected. A later Vercel build is currently constrained by the team's daily deployment quota; the GitHub CI build is the active verification path.
- Protected preview browser QA still requires an authorized preview session; deployment protection must not be bypassed or weakened for testing.

## Explicit onboarding dependency

No real Platform Admin account has been bootstrapped. The account email must be confirmed by the project operator before one-time bootstrap; do not create a guessed admin identity or share a password/secret in chat.
