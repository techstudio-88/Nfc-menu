# TapMenu Phase 1 — B2B foundation

## What is live in Supabase

Project: `xzagpzpnwiqsqlzziiak` (ap-south-1).

Additive migrations applied:
- `tapmenu_b2b_core`
- `tapmenu_b2b_permissions_hardening`
- `tapmenu_rls_policy_and_index_fixes`

The foundation includes:
- Supabase Auth-linked profiles (profile creation trigger; profile metadata is display-only).
- Private platform-admin allowlist in `tapmenu_private.platform_admins`.
- Restaurants with a generated unique `owner_code` (identifier, not a password).
- Restaurant memberships with role constraints and a partial unique index enforcing at most one active primary owner per restaurant.
- Plans, subscriptions, restaurant settings, staff invitations and platform audit records.
- RLS enabled on all eight public application tables.
- Tenant authorization helpers in a non-exposed schema, with `auth.uid()` checks and restricted execution.
- Narrow grants and column-level updates. Public users cannot read profiles or call platform-admin helpers.

## Important rollout boundary

The existing Next.js application still uses its legacy Drizzle/PostgreSQL user and session implementation. Its `src/db/schema.ts`, `src/lib/auth.ts`, and `src/db/index.ts` have not yet been migrated to Supabase Auth. This phase deliberately does not replace that live code path or apply the old `drizzle/rls.sql`, which does not match this new schema.

The Supabase schema is the secure foundation. Phase 2 must implement the trusted provisioning service and migrate application authentication/session handling to Supabase Auth before the UI starts using these tables.

## First Super Admin bootstrap

No Super Admin has been created in this migration. This is intentional: a user identity must first exist in Supabase Auth, and the correct operator account must be explicitly identified. After the operator confirms their account, provision exactly one row in `tapmenu_private.platform_admins` using a trusted SQL Editor session or a server-side service-role operation. Never expose the service-role key or let users self-assign this role.

Example for the verified Auth user UUID (replace the placeholder only after identity verification):

```sql
insert into tapmenu_private.platform_admins (user_id, note)
values ('00000000-0000-0000-0000-000000000000', 'Initial TapMenu platform owner');
```

Do not run the example with the placeholder UUID.

## Security verification

Run `supabase/tests/phase1_b2b_security.sql` as the database owner. Supabase security/performance/health checks reported no warning-severity issues after the final policy/index fix. A private allowlist table intentionally has RLS enabled with no client policies and no client grants.

## Existing demo credentials

The legacy `docs/STATUS.md` describes demo logins. Those are legacy Drizzle demo accounts, not Supabase Auth users and not platform-admin bootstrap credentials. Production demo seeding and the separate legacy `yug-admin` path must be reviewed and disabled or migrated during the app-auth cutover; do not reuse demo credentials for production.
