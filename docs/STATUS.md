# TapMenu 3D — project status

## Current architecture

TapMenu is a greenfield Supabase application. The linked Supabase project is the source of truth for authentication, tenant data, menus, orders, POS, kitchen, staff, inventory, media and platform administration.

- Next.js App Router + TypeScript.
- Supabase Auth with `@supabase/ssr` session cookies.
- Supabase PostgreSQL with RLS, tenant-scoped RPCs and plan-quota triggers.
- Supabase Storage private bucket with tenant-folder policies and signed public-menu asset URLs.
- Supabase Edge Functions for platform administration and staff account lifecycle.
- Vercel Preview environment uses only the public Supabase URL and publishable key. Production configuration is unchanged.

## Current product workflows

The application includes restaurant workspace access requests, platform-admin tenant onboarding, owner/manager settings and CRUD, branches/tables/NFC cards, menu and customizations, customer QR/NFC menu, guest order placement and tracking, POS, kitchen workflow, staff management, notifications, inventory, recipes, reporting and asset upload/delivery.

## Current verification

- Supabase SQL security and operational transactional tests pass; 42 live migrations are reconciled.
- All public database tables have RLS enabled.
- All SECURITY DEFINER functions have a fixed search path.
- Private asset storage is confirmed.
- Latest branch CI is running; lint and typecheck passed, while production build and Playwright are pending.
- Latest READY Preview is `https://nfc-menu-git-phase-1-secure-b2b-f-4ef57d-studiofreelance88-7527.vercel.app` at commit `b38cfa4`; later commits contain migration/test/docs changes. A new deployment hit Vercel's daily API quota. Production is untouched.
- Live Preview browser QA still requires an authorized Vercel SSO session; the temporary bypass used during the attempted check has been revoked.

## Known remaining gates

- The first real Platform Admin identity has not been provisioned; the operator's verified email must be confirmed before one-time bootstrap.
- Real admin/owner/staff end-to-end workflows and full browser regression remain to be tested with authorized accounts.
- Online payment gateway checkout/webhooks remain disabled until provider credentials and webhook signing are configured. Manual cash/UPI collection is supported.
- Production deployment has not been changed.
