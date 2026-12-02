# TapMenu 3D — project status

## Architecture
- Next.js App Router + TypeScript.
- Supabase Auth with `@supabase/ssr` sessions.
- Supabase PostgreSQL with RLS, tenant-scoped RPCs, private platform-admin/username schemas and database-enforced plan quotas.
- Supabase private Storage bucket with tenant-folder policies and signed public-menu asset URLs.
- JWT-verified Supabase Edge Functions for Super Admin and staff lifecycle.
- Vercel Preview uses the public Supabase URL and publishable key only. Production has not been changed.

## Product areas currently implemented
Restaurant owner/manager dashboard; platform console; username/password login; owner and staff provisioning; subscriptions and expiry/suspension; branches, tables, QR and NFC cards; menu management, variants and customizations; animated public customer menu and 3D dish viewer; guest ordering, coupons, order tracking, assistance and feedback; POS; kitchen display and station routing; waiter operations; notifications; inventory and recipes; analytics/reports; private media uploads.

## Current live backend state
- 51 Supabase migrations applied and reconciled with GitHub migration files.
- Both Edge Functions active with JWT verification: platform admin v14, staff lifecycle v10.
- First verified Platform Admin is provisioned.
- No test restaurants or test staff accounts remain in live data.
- Security and operational SQL tests pass; transactional fixtures were rolled back.
- Zero public tables without RLS.
- Private username registration is restricted to service_role.
- SQL expiry regression passed; no test users, restaurants, memberships or username records remain.
- Live catalog audit reports zero public foreign keys without a covering index.
- Guest menu read remains available to authenticated users as well as anon, so owners can open QR links while signed in.

## Release status
- latest tested source is on `phase-1-secure-b2b-foundation` at `1562b165afa6bf01606012bd5b27f1a7f4c99e62`; CI run #382 passed lint, typecheck, production build and 7/7 Playwright tests. Customer assistance actions and owner Overview now have animated feedback; reduced-motion and low-power settings are respected. Cashier has a dedicated `/cashier` workspace and POS order access.
- The latest Ready Preview is commit `e5a3705d564b01bd6251ff4b8d288dc54e537cba`, 10 commits behind the tested branch head. Vercel rejected a fresh Preview deployment at the daily 100-deployment quota (retry after 24 hours). Production remains untouched.
- Authenticated browser regression must be repeated against a fresh Preview with an authorized session.
- Supabase Auth leaked-password protection is still disabled.
- Online gateway checkout/webhooks remain disabled pending provider credentials and signed webhook setup. Cash/manual UPI remain available.
- The original TapMenu Feature Document (100 features: 60 demo + 40 full version) is not currently accessible from the project Library or repository; feature-by-feature sign-off remains open until that exact source is available.


## Cashier workspace regression fix (2026-12-02)
- Added a dedicated `/cashier` route and role-scoped layout; cashier no longer enters the owner-only `/dashboard` layout.
- Added `cashier` to the page guard and POS API authorization, and routed cashier login directly to `/cashier`.
- Expanded unauthenticated Playwright coverage for `/cashier` and `/api/pos`.
- Latest CI commit `008b0f3c6b55f199c963d8006e5a50ebc6243148` passed lint, typecheck, production build and all 7 Playwright tests.
