# TapMenu Phase 1 — greenfield Supabase backend

## Backend source of truth

TapMenu is being built with a new Supabase backend from scratch. No legacy database exists to migrate. Supabase project `xzagpzpnwiqsqlzziiak` in `ap-south-1` is the source of truth.

## Applied database foundation

22 migrations are recorded as applied. The public schema currently contains 35 base tables, all with RLS enabled. The migrations cover:

- Identity and B2B tenancy: profiles, restaurants, memberships, plans, subscriptions, settings, invitations, audit log and private platform-admin allowlist.
- Restaurant operations: branches, tables, NFC cards, kitchen stations, categories, menu items, variants, customization groups/options and item-group links.
- Orders and kitchen: orders, order lines, selected customizations, order status history, kitchen order queue, employees, assignments, notifications and customer assistance.
- Business operations: payment records, coupons, customer feedback, support requests, workspace access requests, inventory and recipes.
- Platform configuration and private menu asset storage.

All 35 public tables have RLS enabled. Active tenant membership grants scoped read access; owner/manager write policies are separate. Sensitive order/payment writes are routed through database RPCs with role checks. Anonymous users cannot directly insert/read order rows or forge payment records.

## Public/guest workflow RPCs

- `get_public_menu(slug)` returns a curated catalog only for active restaurants.
- `resolve_public_table(slug, table_code, card_token)` validates active tables and NFC tokens.
- `place_guest_order(...)` calculates prices on the server from canonical menu data, creates order lines, kitchen queue, order history and pending payment record, and returns a high-entropy public tracking token. Client totals are never trusted. The client key is idempotent per restaurant.
- `get_guest_order_status(token)` returns only a limited public tracking view.
- `submit_guest_feedback(token, rating, comment)` enforces one feedback record per order.
- `create_public_assistance(...)` validates table/NFC context before creating a help request.

## Auth and privileged operations

- Browser/server/Next.js proxy clients use `@supabase/ssr`; generated schema types are in `src/types/database.ts`.
- Login/logout and session context now use Supabase Auth. The session context derives from the verified Auth user and `get_my_tapmenu_context()`.
- The exposed context RPC is SECURITY INVOKER and delegates to a private SECURITY DEFINER helper in the non-exposed schema.
- The platform-admin allowlist is private and deny-by-default. One-time bootstrap is service-role-only, requires a verified Auth email and active profile, refuses a second initial administrator and writes an audit event.
- `tapmenu-invite-staff` is deployed with JWT verification and uses Supabase's service-role Auth Admin API inside Edge Functions to create/update/delete staff identities only after checking the active restaurant owner.
- `tapmenu-platform-admin` is deployed with JWT verification and checks the private platform-admin context before platform operations.
- No real owner or Super Admin identity has been provisioned yet. This is intentional until the operator is verified.

## Application integration progress

The following API areas have been moved to Supabase-backed queries/RPCs: Auth, access requests, platform admin, owner resource CRUD, restaurant settings, staff lifecycle, assets, public menu, guest ordering/tracking/feedback, assistance, order board/lifecycle, POS, staff duty, recipes and notification feed.

The migration is not yet complete. Remaining legacy Drizzle-backed areas include owner analytics, channels/integrations, public quote/summary paths and other routes/helpers. They must be migrated before the old Drizzle runtime dependency and `DATABASE_URL` requirement can be removed.

## Verification performed

- Live SQL checks pass for RLS coverage on all 35 public tables, anonymous write restrictions, RPC privileges, role-based policies and private asset bucket configuration.
- Guest workflow smoke test passed: public menu retrieval, guest order creation, public status tracking and idempotent retry. The smoke test used a rolled-back transaction.
- Supabase Security Advisor has no WARN-level findings. Its only remaining INFO finding is the intentionally policy-less private admin allowlist.

## Remaining gates

1. Migrate every remaining Drizzle-backed API/helper to Supabase.
2. Provision a verified operator Auth identity and run the trusted Super Admin bootstrap.
3. Test platform onboarding and staff lifecycle with real verified identities.
4. Implement and verify payment gateway checkout/webhooks if online gateway payments are required.
5. Pass tenant-isolation, role-matrix, SQL, lint, TypeScript, production build and full Playwright regression tests.
6. Verify the current Preview deployment and runtime routes with authorized QA access.

Phase 1 remains open until all application routes use the greenfield Supabase backend and the full verification suite passes.
