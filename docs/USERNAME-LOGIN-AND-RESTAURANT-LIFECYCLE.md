# TapMenu username login and restaurant lifecycle

## Entry and login
- `/` redirects directly to `/login`.
- The only public application login form contains Username and Password.
- Public signup, demo, password-recovery and set-password entry points redirect to login.
- Username is normalized to lowercase. Restaurant owners and staff use internal Auth email aliases in the reserved `accounts.tapmenu.invalid` domain; customers never see or use these aliases.
- The existing verified Platform Admin may continue using the verified email as the username until a dedicated alias is assigned.
- Supabase Auth owns the persistent session and refresh lifecycle. The app does not issue a separate legacy session cookie.

## Platform Admin provisioning
- Platform Admin → Create restaurant creates the restaurant, owner Auth user, owner membership, settings, kitchen station, starter category and subscription.
- The administrator supplies restaurant name, public slug, owner name, unique username, initial password, plan and duration in days.
- Auth's unique email constraint on the normalized synthetic alias prevents duplicate usernames across owners and staff.
- The initial password is shown only in the creation result for the administrator to hand over securely. It is not stored in restaurant tables or application logs.
- Email-based owner invitations are disabled for new restaurant provisioning.

## Owner and staff
- Owner sign-in routes directly to `/dashboard` (Overview).
- Owner creates staff accounts with a unique username, password, display name and role.
- Staff roles route to their role workspace: kitchen → `/kitchen`, waiter → `/staff`, cashier → `/dashboard/pos`, manager → `/dashboard`.
- Owner can reset passwords, change roles, assign kitchen stations, deactivate or remove staff.
- Removing or deactivating a staff membership blocks the next server-side authorization check.

## Subscription and suspension enforcement
- A restaurant is usable only when its status is active and its subscription is active/trialing with an explicit future `current_period_end`.
- Platform Admin can suspend/reactivate the restaurant and change its plan/subscription.
- The tenant context omits memberships when the subscription is expired or the restaurant is suspended. Server-side tenant routes consequently deny access even if a browser still holds a refreshable Auth session.
- Public menu resolution returns no published menu for a suspended or expired restaurant.
- Order inserts are rejected by a database trigger unless the restaurant subscription is active and unexpired.

## Customer menu, QR and NFC
- Customer QR and NFC records point directly to `/r/<restaurant-slug>` with table/card query parameters.
- The public route opens the restaurant menu directly; it does not route through a software marketing/onboarding screen.
- The existing animated menu, item variants/customizations, guest ordering, bill/checkout methods, order tracking and assistance flows remain on the public menu.

## Important limits
- Online payment gateway checkout remains disabled until the restaurant's provider credentials and signed webhook are configured. Cash and manual UPI collection remain available.
- The current Vercel deployment quota prevented publishing the newest Preview build during this change. The branch CI and local browser tests are the verification source until the new Preview is deployed.
