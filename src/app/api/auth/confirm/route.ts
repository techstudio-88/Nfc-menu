import { NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email", "signup", "magiclink"];

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tokenHash = params.get("token_hash") ?? "";
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code") ?? "";
  const next = params.get("next") === "/set-password" ? "/set-password" : "/login";

  if (!code && (!tokenHash || !type || !TYPES.includes(type))) {
    return NextResponse.redirect(new URL("/login?authError=invalid-link", req.url));
  }

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type! });
  if (error) {
    return NextResponse.redirect(new URL("/login?authError=expired-link", req.url));
  }

  return NextResponse.redirect(new URL(next, req.url));
}
