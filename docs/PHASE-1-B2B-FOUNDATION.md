# TapMenu Phase 1 — B2B foundation

## Applied Supabase schema

Project: `xzagpzpnwiqsqlzziiak` (ap-south-1).

Eight migrations are recorded as applied:
- `20261202065719_tapmenu_b2b_core`
- `20261202065730_tapmenu_b2b_permissions_hardening`
- `20261202065751_tapmenu_rls_policy_and_index_fixes`
- `20261202074015_tapmenu_auth_context_and_admin_bootstrap`
- `20261202074115_tapmenu_service_role_private_schema_usage`
- `20261202074430_tapmenu_single_initial_admin_bootstrap`
- `20261202074518_tapmenu_admin_bootstrap_audit`
- `20261202074611_tapmenu_context_rpc_definer_isolation`

The live database currently contains eight public B2B tables plus the private `tapmenu_private.platform_admins` allowlist. All eight public tables have RLS enabled. The current live row counts are zero for profiles, restaurants, memberships, plans and the other B2B foundation tables.

The foundation includes:
- Supabase Auth-linked profiles created by an Auth trigger.
- A private platform-admin allowlist in the non-exposed `tapmenu_private` schema.
- Restaurants with generated `owner_code` identifiers (never passwords or bearer credentials).
- Restaurant memberships with role constraints and a partial unique index enforcing at most one active owner per restaurant.
- Plans, subscriptions, settings, invitations and platform audit records.
- Tenant authorization helpers that derive identity from `auth.uid()`.
- A public `get_my_tapmenu_context()` SECURITY INVOKER RPC delegating to a private SECURITY DEFINER helper. The public RPC accepts no user ID or tenant ID from the caller.
- A one-time platform-admin bootstrap function executable only by `service_role`; it requires a verified Auth email and active profile, refuses a second bootstrap administrator, and writes a durable audit event.

## Super Admin bootstrap safety

No Super Admin account has been created. This is intentional: the operator's Supabase Auth identity must be independently verified first.

The bootstrap function is the only supported initial bootstrap path. Do not manually insert into `tapmenu_private.platform_admins`, use the old example SQL, infer an operator from an email domain, or grant administrator status through editable user metadata. The service-role key must remain server-only and must never be placed in source control or chat.

## Rollout boundary

The Next.js application is not yet cut over to Supabase Auth. `src/lib/auth.ts` and `src/app/api/auth/[action]/route.ts` still authenticate against legacy Drizzle `users` records and the custom `tm_session` cookie. The Supabase SSR clients and proxy are foundation code only; they do not make Supabase Auth the application's active login provider.

The existing application schema in `src/db/schema.ts` is substantially larger than the new B2B schema. The current Supabase project does not contain the legacy `users`, `branches`, `tables`, menu, order, kitchen, employee, payment and other operational tables. The new B2B schema is not a drop-in replacement for Drizzle. Do not point the app at this database or run the legacy `drizzle/rls.sql` against it.

## Security verification

The live SQL security checks pass for RLS coverage, restricted profile access, context RPC exposure, private schema grants, one-time bootstrap guard and bootstrap audit definition. Supabase Security Advisor has no WARN-level findings; the remaining INFO finding reflects the intentionally policy-less private admin allowlist (deny by default).

## Required before application cutover

1. Establish the authoritative legacy PostgreSQL source or an authorized complete export.
2. Inventory and migrate the full legacy schema, preserving IDs, foreign keys and existing operational records.
3. Design a reversible legacy-user to Supabase Auth identity mapping. Existing scrypt hashes must not be assumed importable as Supabase password hashes; use a verified password reset or migration strategy.
4. Provision encrypted Preview-only database and server-side credentials without exposing them in source control or chat.
5. Cut over login, logout, session refresh/revocation, invitations, tenant context and all protected routes together.
6. Verify the operator account out-of-band and run the restricted one-time bootstrap.
7. Resolve protected-preview QA access and pass runtime, tenant-isolation and Playwright regression tests for guest menu, ordering, POS, kitchen, staff, payments, QR and NFC.

Phase 1 is not complete until the entire existing application is migrated and all verification gates pass.

## Greenfield application backend (2026-12-02)

The product is being built on a **new Supabase backend**. There is no prior production database to migrate and no legacy PostgreSQL connection is required. The project is the authoritative greenfield database.

The new operational schema now covers branches/tables/NFC cards, private food/model assets, kitchen stations, menu categories/items/variants/customizations, orders/line items/status history/kitchen queue, employees/assignments/notifications/assistance, payments, coupons, feedback, support, access requests, inventory and recipes. Restaurant and settings records were extended for presentation, INR pricing, taxes and ordering configuration.

Guest access is deliberately narrow:
- `get_public_menu(slug)` returns a curated public catalog only for active restaurants.
- `place_guest_order(...)` recalculates all line prices on the database from active menu items, variants and linked customizations. Client-supplied totals are ignored. It creates order lines, kitchen queue rows, order history and a pending payment record. A restaurant-scoped idempotency key prevents duplicate orders on retries.
- `get_guest_order_status(public_token)` returns a restricted tracking payload.
- Anonymous clients have no direct write grants on orders or tenant operational tables.
- Private `tapmenu-assets` storage bucket is scoped to a restaurant UUID folder and active restaurant membership.

Generated Supabase TypeScript types are committed at `src/types/database.ts`, and browser/server/proxy clients are typed against that schema.

The Next.js login endpoint and session resolver have now been switched to Supabase Auth. The session context comes from the signed-in JWT and the database `get_my_tapmenu_context()` RPC; the custom `tm_session` cookie is no longer used by the active login flow. Demo login is disabled.

**Backend scope note:** this is the greenfield database foundation and the first public menu/order/Auth integration slice. Existing owner/POS/kitchen/admin API handlers still contain Drizzle calls and must be converted to Supabase queries/RPCs before the entire product is runtime-complete. Do not configure a made-up legacy `DATABASE_URL`; remove the remaining Drizzle runtime dependency as those handlers are migrated.
