# TapMenu Phase 1 — current implementation status

## Completed and verified

- Supabase B2B foundation migrations are applied to project `xzagpzpnwiqsqlzziiak`.
- Eight public B2B tables have RLS enabled and 17 public policies are installed.
- Private platform-admin allowlist is in a non-exposed schema, with no client-role table grants or policies.
- Tenant helper functions use `auth.uid()`; a partial unique index enforces at most one active owner per restaurant.
- The SQL security smoke-test block completed without raising an exception against the live database.
- Legacy `AUTH_SECRET` fallback derived from `DATABASE_URL` was removed; legacy signed-cookie code fails closed unless a 32+ character secret is configured.
- Production cookies in the legacy session implementation are HttpOnly and Secure.
- Legacy shared-passcode `/api/yug-admin` endpoint is retired (HTTP 410).
- Production demo workspace creation is disabled.
- Supabase SSR browser/server clients and Next.js 16 `proxy.ts` session-refresh foundation are committed.
- Added `public.get_my_tapmenu_context()`: a caller-scoped `auth.uid()` RPC that returns only the signed-in user's active profile status, platform-admin flag and restaurant memberships; it accepts no caller-supplied user or tenant ID. The exposed RPC is SECURITY INVOKER and delegates to a SECURITY DEFINER implementation in the non-exposed private schema.
- Added a one-time trusted platform-admin bootstrap function that is executable only by `service_role`, requires an existing Auth user with a verified email and active profile, refuses to add a second bootstrap admin, and writes an audit-log event. It is not callable by anon/authenticated clients.
- Added SQL assertions for Auth context and bootstrap grants, plus a GitHub Actions quality workflow for install/lint/typecheck/build.
- Vercel preview environment has only the Supabase public URL and publishable key for this branch; no Production environment variables were changed.
- Eight Supabase migrations are recorded as applied, including the one-time audited admin bootstrap and SECURITY INVOKER context-RPC isolation.
- Vercel Preview deployment for commit `f3864d824b6aa2c31666884584b8132ecce4c102` reached READY; the build logs confirm Next.js compilation, TypeScript validation and static generation completed.
- GitHub Actions run `46835471699` for commit `f3864d824b6aa2c31666884584b8132ecce4c102` completed successfully: dependency installation, focused Phase 1 ESLint, whole-project TypeScript check and production build all passed.

## Remaining blockers — Phase 1 is NOT complete

### 1. Supabase Auth has not been cut over
- The application login still authenticates against the legacy Drizzle `users` table and custom `tm_session` cookie.
- Supabase SSR clients and proxy refresh are not yet connected to the application's login/logout/authorization flow.
- No Auth users currently exist in the Supabase project; the `auth.users`, `profiles`, B2B `restaurants`, and `restaurant_members` tables currently have zero rows. Consequently the verified operator bootstrap has not yet been exercised end-to-end.
- No verified operator Auth identity exists in the project, so the trusted platform-admin allowlist is empty.

### 2. The legacy application database is not connected to this deployment
- The Vercel project currently has no `DATABASE_URL` or `AUTH_SECRET` environment variable configured. The only configured variables are the two public Supabase values scoped to this preview branch.
- The Supabase project contains the new B2B foundation tables, but not the legacy application tables used by the current Drizzle application (users, branches, tables, menu, orders, employees, payments, etc.).
- Existing application routes still use the legacy Drizzle schema. The new B2B schema is not a drop-in replacement.
- There is no verified source database connection or complete legacy data export available to migrate. Do not point the existing application at the new Supabase database or change production settings until schema/data migration is prepared and validated.

### 3. Browser and end-to-end verification is blocked
- The preview deployment is protected by Vercel SSO. A read-only browser smoke test was redirected to Vercel login for the homepage and API routes, so the actual TapMenu login page and application authorization responses could not be tested.
- The existing Playwright E2E suite depends on the legacy database and demo workspace provisioning. It cannot be run against the current empty Supabase B2B project.
- Vercel build success is not evidence that runtime database-backed workflows or Supabase Auth are working.

### 4. Security follow-up
- Supabase Security Advisor reports one INFO-level finding because the private platform-admin allowlist intentionally has RLS enabled with no client policies. This is the intended deny-by-default configuration; it must remain inaccessible to anon/authenticated roles. No WARN-level security findings remain after moving the exposed context RPC to SECURITY INVOKER.
- No service-role key or database password has been copied into source control or chat.

## Required completion sequence

1. Obtain a verified connection to the existing legacy application database (or a complete authorized data export) and map every legacy table, foreign key, user, restaurant and staff relationship.
2. Provision the required encrypted runtime variables in the Phase 1 Preview environment only, including a real database connection and a 32+ character `AUTH_SECRET` if legacy compatibility is retained during migration. Do not invent credentials.
3. Implement a reversible identity mapping from legacy users to Supabase Auth UUIDs; handle legacy scrypt password hashes safely (force password reset or another explicitly verified migration strategy rather than assuming Supabase can consume them).
4. Connect login, logout, session refresh, account recovery, staff invitation/creation, tenant context and role checks to Supabase Auth and the B2B schema. Remove the custom-cookie path only after all app routes use the new verified identity context.
5. Verify the initial platform operator out-of-band, create the Auth user through the trusted flow, then provision the private allowlist row through a database-owner/service-role operation. Never derive admin status from editable user metadata or email domain alone.
6. Migrate/bridge the full legacy app schema and preserve menu, ordering, POS, kitchen, staff, payments, QR and NFC records before switching application queries.
7. Resolve preview SSO access for authorized testing, run the GitHub quality workflow, Supabase security SQL tests and full Playwright regression suite, and verify runtime logs and tenant-isolation tests.
8. Update the PR evidence and close Phase 1 only after every gate above is green. Do not merge or promote the current preview as a completed authentication migration.

## Security invariants

- Owner IDs are identifiers, never passwords or bearer credentials.
- No public signup or user-editable metadata may grant platform-admin privileges.
- Service-role credentials and database passwords remain server-only and encrypted.
- Persistent sessions must use revocable Supabase refresh sessions, not a never-expiring signed identity cookie.
- Tenant data access must be scoped and enforced by authenticated identity plus database RLS, not by client-supplied restaurant IDs alone.
