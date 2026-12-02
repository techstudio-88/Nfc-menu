# TapMenu Phase 1 — live implementation status

## Source of truth
- GitHub repository: `techstudio-88/Nfc-menu`
- Active implementation branch: `phase-1-secure-b2b-foundation`
- Supabase project: `xzagpzpnwiqsqlzziiak` (ap-south-1)
- Vercel project: `nfc-menu`
- All 51 Supabase migrations are reconciled with the repository migration files.
- The Supabase project is healthy. No legacy database is used by this branch.

## Authentication and account model
- Supabase Auth + `@supabase/ssr` is the only session authority. Server requests validate users through `auth.getUser()` and the caller-scoped tenant-context RPC.
- The root route goes directly to a username/password login form. Public signup, demo, forgot-password and set-password routes redirect to login.
- Username-only restaurant accounts use normalized internal Auth aliases in `accounts.tapmenu.invalid`; real customer-visible emails are not needed for owner/staff sign-in.
- The first verified Platform Admin identity is provisioned in the private allowlist. The bootstrap is one-time and service-role-only.
- Super Admin creates restaurant + owner account + membership + settings + subscription + initial kitchen station/category. The initial password is shown once in the creation result.
- Owner creates staff accounts with unique usernames and passwords; roles are Manager, Kitchen, Waiter and Cashier/POS. Password reset, role change, station assignment, deactivation and removal are supported.
- A private username registry enforces global uniqueness. Its only write path is a SECURITY DEFINER RPC executable by service_role; anon/authenticated cannot read or write the registry.
- Supabase Edge Functions are deployed and JWT-verified: `tapmenu-platform-admin` v14 and `tapmenu-invite-staff` v10.

## Tenant and subscription enforcement
- Tenant identity is derived from the verified Auth user and active membership, not from a client-supplied restaurant ID.
- A restaurant is usable only while restaurant status is active and subscription status is active/trialing with an explicit future end date.
- Expired/suspended accounts lose tenant context even if their browser retains a refreshable Auth session.
- The public menu is not published for expired/suspended restaurants; order creation is also guarded in PostgreSQL.
- Staff-management Edge Function independently checks restaurant status and subscription expiry before creating, listing, changing or removing staff.
- Super Admin can suspend/reactivate restaurants, change plans/status and extend subscriptions for a selected number of days. Plan quotas are enforced in the database.

## Product workflows present in the application
- Owner/manager dashboard and settings; restaurant branding and operating configuration.
- Multi-branch, tables, QR and NFC-card management; generated links resolve directly to the customer menu.
- Menu categories/items, photos/GLB assets, variants, customization groups/options, schedules and availability.
- Animated customer menu, procedural/GLB 3D dish viewer, language support, cart, coupons, guest ordering, order tracking and table assistance.
- POS for dine-in/takeaway/delivery; kitchen display with station routing and realtime updates; waiter floor workflow.
- Staff lifecycle and duty state; notifications and order history.
- Inventory, recipes, stock levels and reporting/analytics.
- Platform console for restaurants, plans, subscriptions, payments, support and configuration.

## Live verification
- Security SQL smoke test: passed.
- Operational transactional E2E SQL test: passed; fixtures rolled back.
- Live public-table RLS audit: zero public tables without RLS.
- Username registry transaction test: passed, including duplicate-name rejection and service-role-only access.
- Subscription-expiry regression: passed; an expired subscription removes owner membership context and unpublishes the customer menu.
- Foreign-key index audit: zero public foreign keys remain without a covering index.
- Latest branch CI run #382 on commit `1562b165afa6bf01606012bd5b27f1a7f4c99e62` passed: lint, TypeScript, production build, Chromium install and all 7 Playwright browser tests. Customer assistance success/loading states and owner Overview motion are included; reduced-motion and low-power devices receive a lighter experience. Cashier has a dedicated `/cashier` workspace and POS order API permission.
- The latest Ready Vercel Preview is commit `e5a3705d564b01bd6251ff4b8d288dc54e537cba`, 10 commits behind the tested branch head. A fresh Preview deployment was rejected by Vercel's 100 deployments/day quota (retry after 24 hours); Production remains untouched.
- Connected-browser access could not be established in this session, and the older Preview cannot be treated as evidence for the latest code.

## Explicit release blockers
1. Deploy a fresh Preview after Vercel's deployment quota resets, then run authenticated browser regression against that exact commit.
2. Test real Super Admin → create restaurant → owner login → create staff → role login → subscription expiry/suspension workflows end-to-end with disposable accounts.
3. Enable Supabase Auth leaked-password protection before production launch.
4. Online payment gateway checkout/webhooks remain disabled until a provider and signed webhook credentials are configured. Cash and manual UPI are supported.
5. The separate original 100-feature source PDF (60 demo + 40 full-version features) is not present in the accessible project Library or repository at this time; do not claim a feature-by-feature 100/100 audit until that exact document is available.

## Security invariants
- No public signup or editable user metadata can grant Platform Admin.
- Service-role secrets never enter browser code or public Vercel variables.
- Guest RPCs are narrowly scoped and validate menu/table/order inputs; staff RPCs validate role and membership.
- Private schemas and allowlists remain inaccessible to anon/authenticated.
- Manual payment marking requires an authorized role; gateway settlement requires a verified provider callback.
