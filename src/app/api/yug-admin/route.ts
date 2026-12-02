import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/db";
import * as S from "@/db/schema";
import { body, handle, HttpError } from "@/lib/api";
import { hashPassword } from "@/lib/auth";
import { loadStarterMenu, provisionRestaurant, slugify } from "@/lib/seed";

export const dynamic = "force-dynamic";
const COOKIE = "yug_admin";
const secret = () => process.env.YUG_ADMIN_SECRET ?? "";
const signature = (value: string) => createHmac("sha256", secret()).update(value).digest("base64url");
const attempts = new Map<string, { count: number; until: number }>();
function throttle(ip: string) {
  const now = Date.now(); const current = attempts.get(ip);
  if (!current || current.until < now) { attempts.set(ip, { count: 1, until: now + 15 * 60_000 }); return; }
  current.count += 1;
  if (current.count > 8) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
}
async function isAdmin() {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  const [label, sig] = value.split(".");
  if (label !== "owner" || !sig || !secret()) return false;
  const expected = signature("owner");
  const a = Buffer.from(sig); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function requireAdmin() {
  if (!(await isAdmin())) throw new HttpError(401, "Admin sign-in required.");
}

export const GET = handle(async () => {
  await requireAdmin();
  const rows = await db.select({
    id: S.restaurants.id, name: S.restaurants.name, slug: S.restaurants.slug,
    createdAt: S.restaurants.createdAt, status: S.restaurants.status,
    ownerName: S.users.name, loginId: S.users.email,
  }).from(S.restaurants)
    .leftJoin(S.restaurantMembers, and(eq(S.restaurantMembers.restaurantId, S.restaurants.id), eq(S.restaurantMembers.role, "owner")))
    .leftJoin(S.users, eq(S.users.id, S.restaurantMembers.userId))
    .orderBy(desc(S.restaurants.createdAt)).limit(200);
  const metadata = await db.select().from(S.platformConfig);
  const details = new Map(metadata.filter(x => x.key.startsWith("merchant:")).map(x => [x.key.slice(9), x.value as { upiId?: string; location?: string }]));
  return { shops: rows.map(r => ({ ...r, ...(details.get(r.id) ?? {}) })) };
});

export const POST = handle(async (req: NextRequest) => {
  const b = await body<Record<string, unknown>>(req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  if (b.action === "login") {
    throttle(ip);
    const supplied = String(b.passcode ?? "");
    const expected = secret();
    if (!expected) throw new HttpError(503, "Admin access is not configured.");
    const a = Buffer.from(supplied); const e = Buffer.from(expected);
    if (a.length !== e.length || !timingSafeEqual(a, e)) throw new HttpError(401, "Incorrect admin passcode.");
    const jar = await cookies();
    jar.set(COOKIE, `owner.${signature("owner")}`, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/yug@admin", maxAge: 60 * 60 * 8 });
    return { ok: true };
  }
  if (b.action === "logout") {
    (await cookies()).delete(COOKIE);
    return { ok: true };
  }
  await requireAdmin();
  if (b.action !== "createShop") throw new HttpError(400, "Unknown action.");
  const name = String(b.shopName ?? "").trim().slice(0, 120);
  const ownerName = String(b.ownerName ?? "").trim().slice(0, 100);
  const upiId = String(b.upiId ?? "").trim().toLowerCase().slice(0, 120);
  const location = String(b.location ?? "").trim().slice(0, 500);
  if (!name || !ownerName || !location || !/^[\w.\-]{2,100}@[\w]{2,50}$/.test(upiId)) {
    throw new HttpError(400, "Enter shop name, owner name, a valid UPI ID and location.");
  }
  const slug = slugify(name);
  if (slug.length < 3) throw new HttpError(400, "Shop name must contain at least 3 letters or numbers.");
  const suffix = randomBytes(3).toString("hex");
  const loginId = `${slug}-${suffix}@restaurantos.local`;
  const password = randomBytes(18).toString("base64url");
  const [user] = await db.insert(S.users).values({ email: loginId, name: ownerName, passwordHash: hashPassword(password) }).returning();
  let restaurantId: string | null = null;
  try {
    const restaurant = await provisionRestaurant({ ownerId: user.id, name, slug: `${slug}-${suffix}` });
    restaurantId = restaurant.id;
    await loadStarterMenu(restaurant.id);
    await db.update(S.branches).set({ address: location }).where(eq(S.branches.restaurantId, restaurant.id));
    await db.insert(S.platformConfig).values({ key: `merchant:${restaurant.id}`, value: { upiId, location } });
    return { ok: true, shop: { name, ownerName, upiId, location, slug: restaurant.slug, loginId, password, loginUrl: "/login" } };
  } catch (error) {
    if (restaurantId) await db.delete(S.restaurants).where(eq(S.restaurants.id, restaurantId));
    await db.delete(S.users).where(eq(S.users.id, user.id));
    throw error;
  }
});
