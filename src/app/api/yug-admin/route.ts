import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Retired legacy administration endpoint.
 * Platform administration must use the authenticated TapMenu platform-admin
 * identity and the private Supabase allowlist. The former shared-passcode
 * cookie is intentionally no longer accepted.
 */
function retired() {
  return NextResponse.json(
    { error: "This legacy admin endpoint has been retired. Use the secure platform administration login." },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  );
}

export const GET = retired;
export const POST = retired;
