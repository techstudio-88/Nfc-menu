# TapMenu Auth email and redirect configuration

The application now supports Supabase Auth invitation acceptance and password recovery:

- Owner approval sends a Supabase invitation to `/auth/confirm?next=/set-password`.
- The callback handles both PKCE `code` callbacks and `token_hash` callbacks.
- The user sets their initial password at `/set-password`.
- The login page links to `/forgot-password`; password recovery uses the same callback and password page.

## Required Supabase Auth URL configuration

In Supabase Dashboard → Authentication → URL Configuration:

1. Set the Site URL to the eventual canonical production URL once the custom domain is configured. Do not leave it at localhost for production.
2. Add the Vercel Preview redirect pattern:
   `https://*-studiofreelance88-7527.vercel.app/**`
3. Add local development:
   `http://localhost:3000/**`
4. When a production/custom domain is selected, add its exact origin/path pattern and set it as Site URL.

The platform-admin approval route constructs the redirect from the current verified Vercel request origin. The Edge Function validates that it is a TapMenu Vercel deployment host and that the path is exactly `/auth/confirm?next=/set-password`.

## Recommended invitation email template

Supabase Dashboard → Authentication → Email Templates → Invite User.

For the strongest SSR/PKCE flow and to reduce email-link prefetch problems, use a link that sends the token hash to the app callback. The approval workflow supplies `.RedirectTo` as the current deployment callback URL:

```html
<h2>You're invited to TapMenu</h2>
<p>Your restaurant workspace is ready. Confirm your invitation and create your password.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Accept invitation</a></p>
```

The app's callback verifies the token hash server-side before redirecting to password setup.

## Recommended password recovery email template

Supabase Dashboard → Authentication → Email Templates → Reset Password.

```html
<h2>Reset your TapMenu password</h2>
<p>Use the secure link below to choose a new password.</p>
<p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset password</a></p>
<p>If you did not request this, you can ignore this email.</p>
```

The reset flow calls `resetPasswordForEmail` with the current deployment's `/auth/confirm?next=/set-password` callback URL.

## Important

- The Supabase Auth redirect allowlist must contain the Preview wildcard above or Supabase will reject invite/recovery redirects.
- Use the custom templates above for the token-hash server callback. The application also supports Supabase's default confirmation URLs (PKCE code query and browser session fragment).
- Never put a service-role key in the email template or client environment.
- Browser QA for Preview still requires a user with authorized Vercel SSO access.
