# TapMenu Phase 1 — greenfield Supabase backend

## Source of truth
TapMenu uses a new Supabase backend from scratch. Project `xzagpzpnwiqsqlzziiak` in `ap-south-1` is the source of truth. The implementation branch is `phase-1-secure-b2b-foundation`. The repository contains 51 migration files, and all 51 are applied to the live project with exact version/name reconciliation.

## Database and security foundation
- Supabase Auth owns identities and sessions; Next.js uses `@supabase/ssr`, secure cookies and `auth.getUser()`.
- Tenant authorization derives from the authenticated user and active restaurant membership.
- Every public application table has RLS enabled. The live audit returned zero public tables without RLS.
- Platform-admin allowlist and username registry live in the private `tapmenu_private` schema with deny-by-default RLS and no anon/authenticated access.
- One-time platform-admin bootstrap requires a verified Auth identity and service-role execution.
- The username registry is written through `public.register_tapmenu_username`, a fixed-search-path SECURITY DEFINER function executable only by `service_role`.
- Guest-facing RPCs calculate totals from canonical database prices and validate active restaurant/table/NFC context, customization rules, coupons and idempotency.
- Staff RPCs validate authenticated membership and role before changing order/kitchen/payment state.
- Subscription guards require active/trialing status and a future explicit expiry; public menu and order creation are also gated.
- Plan quota triggers enforce branch, table, menu-item and employee limits.
- Storage bucket `tapmenu-assets` is private, tenant-folder scoped and serves public menu assets through short-lived signed URLs.

## Application workflows
- Username/password sign-in, no public self-signup.
- Platform Admin restaurant provisioning and subscription management.
- Owner dashboard, settings, branding and tenant CRUD.
- Owner-created staff accounts with globally unique username/password and Manager, Kitchen, Waiter, Cashier/POS roles.
- Branches, tables, QR links, NFC cards and direct customer menu URLs.
- Menu categories, items, translations, schedules, variants, customization groups/options, images and GLB assets.
- Animated guest menu, 3D dish viewer, cart, coupons, guest ordering, tracking, assistance and feedback.
- POS, kitchen display, station routing, waiter operations, notifications and order history.
- Inventory, recipes and analytics/reports.
- Platform overview, restaurant directory, plans, payments, support and configuration.

## Live verification
- `supabase/tests/phase1_b2b_security.sql`: passed against the live database.
- `supabase/tests/phase1_operational_e2e.sql`: passed in a transaction and rolled back all fixtures. It covers tenant isolation, quota, guest orders/coupons, idempotency, invalid table/payment rejection, staff roles, disabled-user isolation and protected columns.
- Username registration transaction test passed, including duplicate username rejection and role grants.
- `supabase/tests/phase1_subscription_expiry.sql` passed; expired subscriptions remove tenant context and unpublish the public menu.
- Live catalog audit: zero public foreign keys remain without a covering index.
- Public RLS audit: zero unprotected public tables.
- Latest CI run #382 on `1562b165afa6bf01606012bd5b27f1a7f4c99e62` passed lint, TypeScript, production build and all 7 Playwright tests. The Ready Preview is on `e5a3705d564b01bd6251ff4b8d288dc54e537cba`, 10 commits behind. Vercel's 100 deployments/day quota blocked a fresh Preview; Production was not modified.
- Authenticated browser QA must be repeated against a new Preview using an authorized browser session.

## Known external release gates
- Enable Supabase leaked-password protection.
- Configure a payment provider and signed webhook before enabling online gateway checkout. Cash and manual UPI remain available.
- Deploy the latest branch to Preview after the Vercel daily deployment quota resets and run real-account browser regression before merging/promoting.
- The original 100-feature source PDF is not currently accessible in the Library/repository; do not infer or invent the missing feature checklist.


## Cashier workspace regression fix (2026-12-02)
- Added a dedicated `/cashier` route and role-scoped layout; cashier no longer enters the owner-only `/dashboard` layout.
- Added `cashier` to the page guard and POS API authorization, and routed cashier login directly to `/cashier`.
- Expanded unauthenticated Playwright coverage for `/cashier` and `/api/pos`.
- Latest CI commit `008b0f3c6b55f199c963d8006e5a50ebc6243148` passed lint, typecheck, production build and all 7 Playwright tests.
