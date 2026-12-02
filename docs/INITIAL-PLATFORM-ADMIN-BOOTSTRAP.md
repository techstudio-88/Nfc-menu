# Initial TapMenu Platform Admin bootstrap

This is a one-time manual step. It is intentionally not exposed as a public signup or unauthenticated API.

## 1. Invite the operator through Supabase Auth

In Supabase Dashboard → Authentication → Users, invite the real operator email address. The operator must open the invitation and complete email verification before proceeding.

Do not create a made-up email or a shared password. Do not paste credentials into GitHub or chat.

## 2. Resolve the verified Auth user ID

After the invitation has been accepted, run this read-only query in Supabase SQL Editor, replacing the email with the exact operator email:

```sql
select id, email, email_confirmed_at
from auth.users
where lower(email) = lower('operator@example.com')
  and email_confirmed_at is not null;
```

Confirm the returned email is exactly the intended platform operator and copy the UUID.

## 3. Execute the one-time bootstrap

Replace the UUID below with the verified user ID. Run as one transaction in SQL Editor:

```sql
begin;
set local role service_role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
select tapmenu_private.bootstrap_platform_admin(
  '00000000-0000-0000-0000-000000000000'::uuid,
  'Initial TapMenu platform operator'
);
commit;
```

The function verifies the target exists in Supabase Auth, has a confirmed email, and has an active profile. It refuses to bootstrap a second platform admin. The audit record is written by the function.

## 4. Verify

```sql
select pa.user_id, u.email, pa.created_at, pa.note
from tapmenu_private.platform_admins pa
join auth.users u on u.id = pa.user_id;
```

Then sign in at the TapMenu Preview `/login` page with the same verified email and the password set through Supabase Auth. The app should route the account to `/admin`.

## Important

- Do not run the bootstrap with an unverified or guessed email.
- Do not grant the function to `anon` or `authenticated`.
- The function is one-time; if the wrong account is bootstrapped, stop and perform a separately audited recovery rather than inserting a second row manually.
- This procedure does not require or expose a service-role key in Vercel or the browser.
