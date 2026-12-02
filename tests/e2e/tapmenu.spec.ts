import { test, expect } from "@playwright/test";

test("application opens directly to username and password login", async ({ page }) => {
  const root = await page.goto("/");
  expect(root?.status()).toBe(200);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Username")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(0);
  for (const path of ["/signup", "/forgot-password", "/set-password", "/demo", "/cashier"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("unauthenticated auth context is empty and never creates a legacy session", async ({ request }) => {
  const response = await request.get("/api/auth/me");
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.user).toBeNull();
  expect(body.role).toBeUndefined();
});

test("owner and platform-admin APIs reject unauthenticated callers", async ({ request }) => {
  for (const path of ["/api/owner/settings", "/api/owner/analytics", "/api/owner/team", "/api/admin"]) {
    const response = await request.get(path);
    expect([401, 403]).toContain(response.status());
  }
  const pos = await request.post("/api/pos", { data: { items: [], tableCode: "TAKEAWAY" } });
  expect([401, 403]).toContain(pos.status());
});

test("public self-signup and demo authentication remain disabled", async ({ request }) => {
  const signup = await request.post("/api/auth/signup", { data: { email: "nobody@example.invalid", password: "not-a-real-password" } });
  expect(signup.status()).toBe(403);
  const demo = await request.post("/api/auth/demo", { data: {} });
  expect(demo.status()).toBe(404);
});

test("malformed invitation and recovery callbacks fail closed", async ({ request }) => {
  const response = await request.get("/api/auth/confirm", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/login?authError=invalid-link");
});

test("public quote and order endpoints validate input before writing", async ({ request }) => {
  const quote = await request.post("/api/public/quote", { data: { items: [] } });
  expect(quote.status()).toBe(400);
  const order = await request.post("/api/public/orders", { data: { items: [] } });
  expect(order.status()).toBe(400);
});

test("unknown restaurant menus are not published", async ({ request }) => {
  const response = await request.get("/api/public/menu/phase1-e2e-nonexistent-restaurant");
  expect(response.status()).toBe(404);
});
