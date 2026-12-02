# Phase 1 implementation notes

## Verified live state
- Supabase project status: `ACTIVE_HEALTHY`.
- Three application migrations are recorded in Supabase migration history.
- Eight public application tables exist and have RLS enabled.
- Platform admin allowlist is in a non-exposed schema.
- The database smoke query confirmed: anon cannot read profiles; authenticated cannot perform unrestricted profile updates; anon cannot execute the platform-admin helper; the one-active-owner unique index exists.
- Supabase issue checks returned no warning-severity findings after the final policy/index migration.

## Not yet complete
- No initial Super Admin has been provisioned. This must follow verification of the operator's Supabase Auth identity.
- Next.js still uses legacy Drizzle/custom-cookie authentication. Supabase Auth cutover and the trusted service layer are Phase 2 work.
- No restaurant tenant or staff accounts have been created.
- No client-facing onboarding or billing flow has been enabled.
