"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/auth/confirm?next=/set-password`,
    });
    setBusy(false);
    if (resetError) {
      setError("Could not send a reset link. Check the email address and try again.");
      return;
    }
    setSent(true);
  }

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-12">
      <div className="senso-auth-glow pointer-events-none absolute inset-0" />
      <section className="senso-auth-card relative w-full max-w-md rounded-[2rem] border p-7 sm:p-10">
        <Link href="/" className="senso-wordmark block text-center text-2xl">TAPMENU</Link>
        {sent ? (
          <div className="py-8 text-center">
            <h1 className="font-display text-3xl text-ink">Check your inbox</h1>
            <p className="mt-4 text-sm leading-7 text-mute">If an account exists for that address, a secure password-reset link has been sent.</p>
          </div>
        ) : (
          <>
            <p className="mt-8 text-center text-[10px] font-semibold tracking-[.25em] text-signal">ACCOUNT RECOVERY</p>
            <h1 className="mt-3 text-center font-display text-4xl text-ink">Reset password</h1>
            <p className="mt-3 text-center text-sm leading-7 text-mute">We’ll send a secure link to the email registered with your restaurant workspace.</p>
            <form onSubmit={submit} className="mt-8 grid gap-4">
              <Field label="Work email"><Input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} /></Field>
              {error && <p role="alert" className="rounded-lg border border-signal/25 bg-signal-soft px-3 py-2 text-sm text-signal-deep">{error}</p>}
              <Button type="submit" variant="primary" size="lg" busy={busy}>Send reset link</Button>
            </form>
          </>
        )}
        <p className="mt-6 text-center text-sm text-mute"><Link href="/login" className="text-brand hover:underline">Back to sign in</Link></p>
      </section>
    </main>
  );
}
