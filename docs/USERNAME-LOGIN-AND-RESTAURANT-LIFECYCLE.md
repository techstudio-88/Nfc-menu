# Username login and restaurant lifecycle

## Entry and login
- `/` redirects directly to `/login`.
- The login form contains only Username and Password.
- Public signup, demo, forgot-password and set-password routes redirect to login.
- Restaurant owner and staff usernames are normalized to lowercase and use internal aliases in the reserved `accounts.tapmenu.invalid` domain. Customers never see or use these aliases.
- The existing verified Platform Admin continues to sign in using the verified email in the Username field.
- Supabase Auth owns the persistent session and refresh lifecycle. No legacy custom session cookie is used.

## Platform Admin provisioning
- Platform Admin → Create restaurant provisions restaurant, owner Auth user, owner membership, restaurant settings, initial kitchen station, starter category and subscription.
- Admin supplies restaurant name, public slug, owner name, unique username, initial password, plan and subscription duration (1–3650 days).
- A service-role-only RPC writes the username to the private global registry. Auth's unique email alias is a second uniqueness barrier.
- Initial password is displayed only in the successful creation result; it is not stored in restaurant tables or application logs.
- Email-based owner invitation approval is disabled; new restaurant access is provisioned by Platform Admin through Create restaurant.

## Owner and staff
- Owner sign-in routes directly to the restaurant Overview dashboard.
- Owner creates staff accounts with unique username, password, display name and role.
- Supported roles: Manager, Kitchen, Waiter and Cashier/POS. Each role routes to its relevant workspace.
- Owner can reset passwords, change roles, assign kitchen stations, deactivate or remove staff.
- Staff Edge Function verifies owner membership, active restaurant status and active/unexpired subscription before every staff-management action.
- Removing or deactivating staff blocks subsequent server-side authorization checks.

## Subscription and suspension enforcement
- Restaurant access requires active restaurant status and active/trialing subscription with an explicit future `current_period_end`.
- Platform Admin can suspend/reactivate a restaurant, change plan/status and set a renewal duration.
- Expired/suspended tenants lose workspace access even if the browser retains a refreshable Auth session.
- Public menu resolution returns no published menu for expired/suspended restaurants.
- Order inserts are rejected by a database trigger unless the restaurant subscription is active and unexpired.

## Customer menu, QR and NFC
- QR/NFC records point directly to `/r/<restaurant-slug>` with table/card query parameters.
- Customer scans/taps open the menu directly, without an intermediate software landing page.
- Existing animated menu, 3D dish viewer, item variants/customizations, guest ordering, coupons, tracking, assistance and feedback remain on the public menu.

## Important limits
- Online gateway checkout is disabled until a provider and signed webhook are configured. Cash and manual UPI are supported.
- The newest source has passed SQL security and operational tests. Fresh Vercel Preview deployment and authenticated browser regression remain release gates.
