import { body, handle, HttpError } from "@/lib/api";
import { getSession, homeFor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const attempts = new Map<string, { n: number; reset: number }>();
function throttle(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  if (!a || a.reset < now) {
    attempts.set(key, { n: 1, reset: now + 10 * 60_000 });
    return;
  }
  a.n++;
  if (a.n > 10) throw new HttpError(429, "Too many attempts. Please wait a few minutes.");
}

export const GET = handle(async (_req, ctx) => {
  const { action } = await ctx.params;
  if (action !== "me") throw new HttpError(404, "Not found");
  const s = await getSession();
  if (!s) return { user: null };
  return { user: s.user, role: s.role, restaurant: s.restaurant, employeeId: s.employeeId, home: homeFor(s) };
});

export const POST = handle(async (req, ctx) => {
  const { action } = await ctx.params;
  const supabase = await createClient();

  if (action === "logout") {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw new HttpError(500, "Could not end the session.");
    return { ok: true };
  }

  const b = await body<Record<string, unknown>>(req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";

  if (action === "login") {
    const username = String(b.username ?? "").trim().toLowerCase();
    const password = String(b.password ?? "");
    if (!/^[a-z0-9][a-z0-9._@-]{2,79}$/.test(username) || !password || password.length > 1024) throw new HttpError(400, "Enter your username and password.");
    throttle("login:" + ip + ":" + username);
    const email = username.includes("@") ? username : username + "@accounts.tapmenu.invalid";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new HttpError(401, "Incorrect username or password.");
    const s = await getSession();
    if (!s) {
      await supabase.auth.signOut({ scope: "local" });
      throw new HttpError(403, "This account is disabled, suspended or has an expired subscription. Contact your TapMenu administrator.");
    }
    return { ok: true, home: homeFor(s) };
  }

  if (action === "signup") {
    throw new HttpError(403, "Workspace creation is managed by the TapMenu platform administrator.");
  }
  if (action === "demo") {
    throw new HttpError(404, "Demo access is disabled.");
  }
  throw new HttpError(404, "Not found");
});
