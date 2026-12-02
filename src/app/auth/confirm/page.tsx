"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function safeNext(value: string | null) {
  return value === "/set-password" ? value : "/set-password";
}

export default function AuthConfirmPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your secure sign-in link…");
  const [verifyUrl, setVerifyUrl] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const tokenHash = params.get("token_hash");
    const type = params.get("type");
    const code = params.get("code");
    const next = safeNext(params.get("next"));

    if (code) {
      const query = new URLSearchParams({ code, next });
      setVerifyUrl(`/api/auth/confirm?${query.toString()}`);
      setMessage("Your secure sign-in is ready. Continue to finish account setup.");
      return () => { active = false; };
    }

    if (tokenHash && type) {
      const query = new URLSearchParams({ token_hash: tokenHash, type, next });
      setVerifyUrl(`/api/auth/confirm?${query.toString()}`);
      setMessage("Your secure link is ready. Continue to verify your email and finish account setup.");
      return () => { active = false; };
    }

    const supabase = createClient();
    // Default Supabase email templates return the verified session in URL fragments.
    // The SSR browser client consumes that fragment and persists the session cookies.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session) {
        setMessage("This link is invalid or has expired. Request a fresh invitation or password reset.");
        return;
      }
      router.replace(next);
    });

    return () => { active = false; };
  }, [router]);

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <section className="senso-auth-card w-full max-w-md rounded-3xl border p-8 text-center">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full bg-brand/10 text-xl text-brand">✓</div>
        <h1 className="font-display text-3xl text-ink">Secure account verification</h1>
        <p role="status" className="mt-4 text-sm leading-7 text-mute">{message}</p>
        {verifyUrl && <button type="button" onClick={() => window.location.assign(verifyUrl)} className="mt-6 w-full rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:brightness-110">Verify and continue</button>}
      </section>
    </main>
  );
}
