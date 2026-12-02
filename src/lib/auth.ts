import { createClient } from "@/lib/supabase/server";
import { randomBytes, scryptSync } from "node:crypto";
import { HttpError } from "@/lib/api";

// Transitional password hash helper retained only for dormant legacy seed/admin modules.
// Supabase Auth is the sole login credential verifier; this hash is never used to authenticate sessions.
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export type Session = {
  user: { id: string; email: string; name: string; platformRole: string };
  restaurantId: string | null;
  role: string | null;
  restaurant: { id: string; name: string; slug: string; status: string; theme: string; primaryColor: string; accentColor: string } | null;
  employeeId: string | null;
};

type Membership = {
  restaurant_id: string;
  slug: string;
  name: string;
  status: string;
  role: string;
  theme?: string;
  primary_color?: string;
  accent_color?: string;
};

type TapMenuContext = {
  user_id: string;
  disabled: boolean;
  is_platform_admin: boolean;
  memberships: Membership[];
};

export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const authUser = authData.user;
  if (authError || !authUser || !authUser.email) return null;

  const { data, error } = await supabase.rpc("get_my_tapmenu_context");
  if (error || !data) return null;
  const context = data as unknown as TapMenuContext;
  if (context.user_id !== authUser.id || context.disabled) return null;

  const membership = context.memberships?.[0] ?? null;
  let employeeId: string | null = null;
  if (membership) {
    const { data: employee } = await supabase
      .from("employees")
      .select("id,active")
      .eq("restaurant_id", membership.restaurant_id)
      .eq("user_id", authUser.id)
      .maybeSingle();
    if (employee && !employee.active) return null;
    employeeId = employee?.id ?? null;
  }

  return {
    user: {
      id: authUser.id,
      email: authUser.email,
      name: String(authUser.user_metadata?.display_name ?? authUser.user_metadata?.name ?? authUser.email.split("@")[0]),
      platformRole: context.is_platform_admin ? "platform_admin" : "user",
    },
    restaurantId: membership?.restaurant_id ?? null,
    role: membership?.role ?? null,
    restaurant: membership ? {
      id: membership.restaurant_id,
      name: membership.name,
      slug: membership.slug,
      status: membership.status,
      theme: membership.theme ?? "noir",
      primaryColor: membership.primary_color ?? "#f59e0b",
      accentColor: membership.accent_color ?? "#ea580c",
    } : null,
    employeeId,
  };
}

export type TenantCtx = Session & { restaurantId: string; role: string; restaurant: NonNullable<Session["restaurant"]> };

/** Require a signed-in active member of a restaurant. Database RLS remains the final tenant boundary. */
export async function requireTenant(roles: string[], opts: { write?: boolean } = {}): Promise<TenantCtx> {
  const s = await getSession();
  if (!s) throw new HttpError(401, "Please sign in.");
  if (!s.restaurantId || !s.role || !s.restaurant) throw new HttpError(403, "No restaurant workspace on this account.");
  if (!roles.includes(s.role)) throw new HttpError(403, "You do not have permission for this action.");
  if (opts.write && s.restaurant.status !== "active") {
    throw new HttpError(403, "This workspace is not active. Contact platform support.");
  }
  return s as TenantCtx;
}

export async function requirePlatformAdmin() {
  const s = await getSession();
  if (!s) throw new HttpError(401, "Please sign in.");
  if (s.user.platformRole !== "platform_admin") throw new HttpError(403, "Platform administrators only.");
  return s;
}

export const OWNER_ROLES = ["owner", "manager"];
export const ALL_STAFF = ["owner", "manager", "kitchen", "waiter", "cashier"];

export function homeFor(s: Session) {
  if (s.user.platformRole === "platform_admin") return "/admin";
  if (s.role === "kitchen") return "/kitchen";
  if (s.role === "waiter") return "/staff";
  return "/dashboard";
}
