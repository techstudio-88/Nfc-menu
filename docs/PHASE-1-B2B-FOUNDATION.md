# TapMenu Phase 1 — greenfield Supabase backend

## Backend source of truth

TapMenu is being built with a new Supabase backend from scratch. No legacy database is being migrated. Supabase project `xzagpzpnwiqsqlzziiak` in `ap-south-1` is the source of truth.

## Database and security foundation

The 42 applied migrations create the platform/tenant/subscription model and the complete restaurant operational schema: branches, tables, NFC cards, kitchen stations, menu categories/items/variants/customizations, media, orders and item snapshots, kitchen queue, status history, employees/assignments, notifications, assistance, payment records, coupons, feedback, support, access requests, inventory and recipes.

- Every public table has RLS enabled; tenant reads/writes are scoped to authenticated membership and role. Membership helpers reject disabled profiles and suspended restaurants. Column-level grants prevent owners from changing plan/status/owner identity, profile disablement, membership provisioning or employee identity; kitchen writes are RPC-only and staff may directly change only their own duty flag.
- Plan quota triggers enforce branch, table, menu-item and employee limits.
- The private `tapmenu_private` schema contains the platform-admin allowlist and authorization helpers.
- The one-time Super Admin bootstrap is service-role-only, requires a verified Auth user, records an audit event and refuses a second bootstrap.
- Guest-facing RPCs calculate totals from canonical database prices and enforce active restaurant/table/NFC context, coupon rules and idempotency. Public assistance requests are idempotent per table while a request remains open.
- Staff RPCs validate the authenticated membership and role before changing order/kitchen/payment state.
- All SECURITY DEFINER functions have fixed search paths. The public SECURITY DEFINER RPC warnings in Supabase Advisor correspond to deliberately exposed guest APIs and authenticated staff actions with their own internal authorization checks.
- The unused starter-menu SECURITY DEFINER helper is restricted to `service_role`.

## Storage

Bucket `tapmenu-assets` is private, with a 25 MiB maximum object size. Tenant-folder storage policies control upload/read/update/delete. Public menu media is resolved only for an asset referenced by an active restaurant/menu and served through a short-lived signed URL.

## Authentication and application integration

- Next.js browser/server/proxy clients use `@supabase/ssr` and generated types in `src/types/database.ts`.
- Login, logout and session resolution use Supabase Auth. The tenant context is derived from the verified Auth identity and `get_my_tapmenu_context()`.
- The legacy `tm_session` cookie authentication and Drizzle/PostgreSQL runtime have been removed from the Phase 1 branch.
- Application APIs for tenant CRUD, restaurant settings, access requests, admin workflows, staff lifecycle, assets, public menu, guest orders/tracking, assistance, order board, POS, kitchen, inventory, recipes, notifications, analytics and reports are Supabase-backed.
- Platform admin and staff account administration run in deployed JWT-verified Supabase Edge Functions; service-role credentials remain inside Supabase.
- Online gateway checkout remains disabled until a payment provider and signed webhook secret are configured. Cash and UPI/manual collection are available.

## Verification performed

- Live SQL audit: zero public tables without RLS; zero SECURITY DEFINER functions without fixed search paths; private asset bucket confirmed.
- `supabase/tests/phase1_b2b_security.sql` passed.
- `supabase/tests/phase1_operational_e2e.sql` passed and rolled back all test fixtures. It covers cross-tenant and disabled-user isolation, trial quota, guest order/coupon totals, idempotent order and assistance retries, invalid table/payment rejection, kitchen/waiter/cashier permissions and column-grant restrictions.
- Latest branch CI is running; lint and TypeScript passed, with production build and Playwright steps pending.
- READY Vercel Preview: `https://nfc-menu-git-phase-1-secure-b2b-f-4ef57d-studiofreelance88-7527.vercel.app` at commit `b38cfa4`; latest branch head contains migration/test/docs updates only. Vercel's daily deployment quota currently blocks a new preview build.
- Browser QA remains blocked by Vercel SSO until an authorized test session is available.

## Remaining Phase 1 gates

1. Confirm the operator's verified email and bootstrap the first Platform Admin. No real Auth users or tenant workspaces have been created yet.
2. Test platform onboarding and staff lifecycle with real verified accounts.
3. Complete authorized Playwright/browser regression for the real application workflows.
4. Configure and verify online gateway checkout/webhooks only if required in Phase 1.
5. Verify the latest Preview deployment and then close Phase 1. Production remains untouched.
