# TapMenu Phase 1 — current implementation status

## Completed in the Phase 1 branch
- Supabase B2B foundation migrations applied to project `xzagpzpnwiqsqlzziiak`.
- Eight public tables have RLS enabled; private platform-admin allowlist is not exposed to client roles.
- Tenant membership helpers use `auth.uid()`; at most one active owner membership is enforced by a unique partial index.
- Database smoke test passed against the live Supabase database.
- Legacy `AUTH_SECRET` fallback derived from `DATABASE_URL` removed. The legacy app now fails closed unless `AUTH_SECRET` is at least 32 characters.
- Production session cookies are always Secure and HttpOnly.
- Legacy shared-passcode `/api/yug-admin` endpoint is retired (HTTP 410).
- Demo workspace creation is disabled in production and is shown only when explicitly enabled outside production with `TAPMENU_SEED_DEMO=true`.
- GitHub changes are on `phase-1-secure-b2b-foundation`; draft PR #2 is open.

## Not complete — do not deploy as a completed auth migration
- The Next.js app still authenticates against the legacy Drizzle `users` table and custom `tm_session` cookie. Supabase Auth is not yet integrated into the app.
- Existing application routes still query the legacy Drizzle tables. The new Supabase `restaurants` / `restaurant_members` schema is not a drop-in replacement: column sets, role names and linked application tables differ.
- No verified operator Supabase Auth user has been supplied/identified, so no Super Admin allowlist row has been provisioned.
- No Supabase Auth URL/anon key/service-role runtime configuration was verified for the Vercel deployment. Do not put a service-role key in client code or commit it.
- No full legacy data migration or dual-read/dual-write compatibility layer has been implemented.
- Build/typecheck and browser E2E have not passed. The previous local dependency installation timed out; current Vercel status check for the branch commit is pending.

## Required next implementation steps
1. Verify the deployment's Supabase Auth URL and anon key configuration without exposing secret values; provision server-only service-role credentials through the deployment's encrypted environment settings only if needed for trusted admin operations.
2. Identify and verify the initial operator Auth user out-of-band, then provision exactly one private platform-admin allowlist record through a trusted database-owner operation.
3. Design and execute a reversible migration mapping legacy users, restaurants, memberships, employees and dependent records to Auth UUIDs while preserving stable restaurant IDs or introducing an explicit mapping.
4. Implement Supabase SSR cookie handling, refresh-token rotation, logout/revocation and per-request user validation.
5. Migrate login, admin, staff creation/invitations and tenant authorization together; do not leave any alternate admin credential path.
6. Run clean install, build, typecheck, security tests and end-to-end regression tests for guest menu, customer ordering, POS, kitchen, staff, payments, QR/NFC, and platform admin before merge.

## Security notes
- The Owner ID is an identifier, never a password or bearer credential.
- No public signup or user-editable metadata may grant platform-admin privileges.
- Service-role credentials must remain server-only.
- Persistent login must use revocable refresh sessions, not a never-expiring signed identity cookie.
