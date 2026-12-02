# TapMenu Phase 1 — current implementation status

## Greenfield backend decision

TapMenu is being built on a **new Supabase backend from scratch**. The linked Supabase project `xzagpzpnwiqsqlzziiak` in `ap-south-1` is the only backend source of truth. No legacy database connection or legacy data import is being used.

## Backend implemented

- Supabase Auth is the credential and session authority. Next.js uses `@supabase/ssr`, secure Auth cookies, `auth.getUser()`, and the caller-scoped `get_my_tapmenu_context()` RPC.
- The legacy custom `tm_session` authentication flow and Drizzle/PostgreSQL application backend have been removed from the Phase 1 branch. There are no `DATABASE_URL` or `AUTH_SECRET` runtime requirements in this branch.
- Runtime dependencies and source modules for Drizzle/PostgreSQL have been removed after their callers were migrated. Tenant CRUD, menu, POS, orders, kitchen, staff, inventory, recipes, media, notifications, analytics, reports, and platform workflows use Supabase/PostgREST/RPC/Edge Functions.
- All public application tables have RLS enabled. Tenant identity is derived from `auth.uid()`; client-supplied restaurant IDs are never accepted as proof of access. Membership helpers also reject disabled profiles and suspended restaurants.
- Private platform-admin allowlist lives in the non-exposed `tapmenu_private` schema. One-time bootstrap requires a verified Auth identity, service-role execution, and rejects a second bootstrap. The exact operator invite, SQL bootstrap and verification procedure is in `docs/INITIAL-PLATFORM-ADMIN-BOOTSTRAP.md`.
- Platform-admin and owner staff lifecycle operations run in JWT-verified Supabase Edge Functions. Service-role credentials remain inside Supabase.
- Owner invitations support Supabase Auth email confirmation, secure initial password setup, and server-side PKCE/token-hash callback handling. Password recovery uses the same verified callback and password-update flow; see `docs/SUPABASE-AUTH-EMAIL-SETUP.md` for required Auth URL and email-template configuration.
- Guest menu/order/tracking, NFC/table validation, assistance, feedback, kitchen/order status and manual payment updates use narrowly scoped RPCs with server-side price calculation, role checks, idempotency, and audit/history writes. Kitchen queue writes are RPC-only; public assistance requests are idempotent per table while an earlier request remains open.
- Plan quota triggers enforce branch, table, menu-item and employee limits at database level. Column-level grants prevent owners from changing restaurant status, plan assignment or owner identity; profile disablement, membership provisioning and employee lifecycle are service-role controlled. Staff can only update their own duty flag.
- Storage bucket `tapmenu-assets` is private. Tenant-folder policies govern member access; public menu assets are exposed only through short-lived signed URLs when linked to an active restaurant/menu. Bucket limit is 25 MiB to support the GLB upload limit.
- Online gateway checkout is deliberately disabled until a provider and webhook signing secret are configured. Cash and UPI/manual collection are available; no unverified payment is marked paid.

## Live Supabase verification

- All public tables have RLS enabled; the live audit returned zero public tables without RLS.
- All SECURITY DEFINER functions in `public` and `tapmenu_private` have a fixed search path.
- The asset bucket is confirmed private.
- `supabase/tests/phase1_b2b_security.sql` passed.
- `supabase/tests/phase1_operational_e2e.sql` passed in a transaction and rolled back its fixtures. It covers two-tenant isolation, trial branch quota, public guest ordering, server-calculated coupon/tax totals, idempotent order and assistance retries, invalid table/payment rejection, tracking, kitchen/waiter/cashier role boundaries, disabled-user isolation, protected column grants and staff order status.
- The live database contains zero test Auth users, restaurants, or memberships after rollback.
- Supabase Advisor INFO: the private platform-admin allowlist has RLS enabled and no policies, intentionally deny-by-default.
- Supabase Advisor WARN findings: public guest-facing RPCs and authenticated staff RPCs are SECURITY DEFINER by design. They are explicitly granted only to the required API roles, use fixed search paths, and validate the table/NFC token, public tracking token, tenant membership, or staff role internally. The unused starter-menu SECURITY DEFINER RPC has been restricted to service_role only.

## Build and deployment verification

- Latest Phase 1 branch: `phase-1-secure-b2b-foundation`.
- GitHub Actions runs `46853132390` and `46853123249` passed lint, TypeScript check, production build, Chromium installation, and the Playwright Supabase auth/API-boundary regression suite on branch head `cd89c22bc0cf776d1562d02f0b380d5e2cf37804`.
- Vercel Preview deployment `dpl_EvQSmsF6Q4hvpUNmV6qETbvLUJXg` is READY for application commit `8d53ff9a3129a14b8f03b8647e0c71627bed2f67`. Later commits changed documentation and CI tests only; a new deployment for the docs/test-only head was blocked by Vercel's 100-deployments-per-day API quota (retry window 24 hours). Production was not deployed.
- Vercel Preview is protected by SSO. A live browser check was attempted, but Vercel returned its SSO login portal on every route before requests reached TapMenu; the temporary bypass token was revoked. CI Playwright tests run locally against the Supabase-connected Next.js server and passed, but authenticated live-preview QA still requires an authorized Vercel session.
- Production deployment and production environment variables have not been changed.

## Remaining Phase 1 gates

1. Confirm the operator's verified email identity and provision the first Platform Admin through the one-time bootstrap. No guessed admin identity has been created.
2. Complete Supabase Auth Site URL/redirect allowlist and Invite/Reset email-template setup; the exact setup is documented in `docs/SUPABASE-AUTH-EMAIL-SETUP.md`.
3. Exercise platform-admin onboarding, owner invitation/password setup, staff lifecycle and restaurant workflows with real verified test identities.
4. Run authorized browser/Playwright regression across owner, manager, kitchen, waiter, cashier, guest menu/order/tracking, POS, inventory, reports and media. Vercel Preview SSO currently blocks unauthenticated browser QA.
5. Configure and verify a chosen online payment gateway and signed webhook flow only if gateway checkout is in Phase 1 scope. Until then, gateway checkout remains explicitly disabled.
6. Verify the fresh Preview deployment of the latest commit and then close Phase 1. Do not merge/promote an unverified branch.

## Security invariants

- No public signup or editable user metadata can grant platform-admin privileges.
- Owner codes and restaurant IDs are identifiers, never passwords or bearer credentials.
- Service-role credentials never enter browser code or Vercel public environment variables.
- Tenant isolation is enforced by Auth identity plus RLS/RPC checks.
- Manual payment marking requires an authorized role; gateway settlement requires a verified provider callback.
