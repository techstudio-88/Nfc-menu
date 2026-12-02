# TapMenu Phase 1 — current implementation status

## Greenfield backend decision

TapMenu is being built on a **new Supabase backend from scratch**. There is no legacy production database to migrate, and no old Supabase project or legacy database connection is required. The linked Supabase project `xzagpzpnwiqsqlzziiak` is the new authoritative backend.

## Completed and live in Supabase

- 22 migrations are recorded as applied; migration filenames in this branch have been aligned to the exact remote versions.
- 35 public tables exist and all 35 have RLS enabled.
- The schema covers platform/tenants/plans/subscriptions, profiles/memberships/settings/invites/audit, branches/tables/NFC, menu/categories/variants/customizations, media, orders/order lines/status history/kitchen queue, employees/assignments/notifications/assistance, payments/coupons/feedback/support/access requests, inventory and recipes.
- Tenant read policies are membership-scoped. Operational write policies are role-restricted; order, payment and guest write paths use narrowly scoped database functions instead of broad client table grants.
- Private platform-admin allowlist is in the non-exposed `tapmenu_private` schema. Its one-time bootstrap requires a verified Auth identity and service-role execution, rejects a second bootstrap and audits the event.
- Public RPCs now provide active restaurant menu payloads, table/NFC validation, guest order creation, guest order tracking, feedback and customer assistance.
- Guest order creation calculates prices in PostgreSQL from canonical menu/variant/customization rows, ignores client totals, creates kitchen/order/payment history records and uses restaurant-scoped idempotency keys.
- Private media bucket `tapmenu-assets` is configured; uploaded menu media uses restaurant UUID folders and member-scoped upload policies. Public asset resolution only exposes media attached to an active restaurant/menu.
- Staff lifecycle and platform-admin operations are deployed as JWT-verified Supabase Edge Functions using server-side service-role credentials inside Supabase, never in the Next.js client.
- Order lifecycle, kitchen status, assignments, payment marking and priority changes have tenant/role-checked RPCs.
- Generated Supabase types are committed at `src/types/database.ts`; browser/server/proxy clients are typed against the live schema.
- Next.js login/logout/session context has been switched to Supabase Auth. Tenant context is derived from the verified Auth user and the caller-scoped `get_my_tapmenu_context()` RPC; the active login flow no longer uses the custom `tm_session` cookie.
- Owner resource CRUD, restaurant settings, team management, access requests, guest menu/order/tracking, assets, assistance, order board, POS, staff duty, recipes and notification feed have begun moving to Supabase-backed APIs.
- Live SQL verification passed for 35-table RLS coverage, anonymous write restrictions, public RPC grants, private storage configuration and role-based policies.
- Live guest-order smoke test passed for public menu retrieval, guest order placement, status tracking and idempotent retry. Test rows were created in a transaction and rolled back.
- Supabase Security Advisor has no WARN-level findings. The remaining INFO finding is the intentionally policy-less private admin allowlist (deny by default).

## Still incomplete — Phase 1 is NOT complete

- No real Auth users, profiles, restaurants, memberships or Super Admin identity have been provisioned yet. This is a fresh backend, not a migration failure. The trusted initial Super Admin bootstrap must wait until the operator identity is verified.
- The UI/API migration is not complete. Some legacy Drizzle-backed endpoints and helpers remain, including owner analytics, channel/integration handling, public quote/summary flows and other operational paths. They still expect the old Drizzle schema and a `DATABASE_URL`, which is intentionally not configured.
- The new Supabase schema and the old Drizzle schema are not column-for-column compatible. Remaining routes must be migrated to Supabase queries/RPCs; do not add a guessed database URL or create a fake legacy database.
- Payment gateway checkout/webhook integration is not yet implemented for the greenfield backend. Current supported guest order methods are cash, UPI and card as manual payment records; gateway settlement must not be represented as complete.
- The platform admin and staff Edge Functions are deployed, but their full live workflows have not been exercised with real verified owner/admin identities.
- Preview browser QA remains protected by Vercel SSO. Full application runtime and Playwright regression coverage has not passed against a provisioned tenant.
- Latest code changes require a fresh successful GitHub CI run and a new Vercel Preview deployment before build/runtime status can be marked green.

## Required completion sequence

1. Finish migrating every remaining Drizzle-backed API/helper and remove the runtime Drizzle/PostgreSQL dependency only after all callers are migrated.
2. Finish the owner/manager/kitchen/waiter/cashier permission matrix, tenant-isolation tests and transactional order/kitchen/payment workflows.
3. Verify the initial platform operator identity out-of-band, provision the Supabase Auth user, then run the one-time service-role Super Admin bootstrap.
4. Exercise platform onboarding, owner invitation, staff lifecycle, menu/media, QR/NFC, guest order, POS, kitchen, inventory, reports and customer tracking with real test tenants.
5. Implement and verify the chosen UPI/payment gateway flow, including signed webhooks, idempotency and refund reconciliation, if the product requires online gateway payments.
6. Resolve authorized Preview QA access; pass full GitHub lint/typecheck/build, live SQL security tests and Playwright E2E suite.
7. Only then close Phase 1. Do not merge/promote an unverified branch.

## Security invariants

- No public signup or editable user metadata can grant platform-admin privileges.
- Owner codes and restaurant IDs are identifiers, never passwords or bearer credentials.
- Service-role credentials remain inside Supabase Edge Functions or encrypted server-only configuration.
- Tenant data access is enforced by Auth identity plus RLS/RPC checks, not client-supplied restaurant IDs alone.
- No online payment is marked paid without a verified provider callback or an authorized manual payment action.
