"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input } from "@/components/ui";

export default function SetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (authError || !data.user) {
        setError("Your invitation or recovery link is no longer active. Request a fresh link.");
      } else {
        setEmail(data.user.email ?? "");
        setReady(true);
      }
    });
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 10) return setError("Use at least 10 characters for your password.");
    if (password !== confirm) return setError("The passwords do not match.");
    setBusy(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setBusy(false);
      return;
    }
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    const session = await response.json().catch(() => ({}));
    router.replace(session.home ?? "/login");
    router.refresh();
  }

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-12">
      <div className="senso-auth-glow pointer-events-none absolute inset-0" />
      <section className="senso-auth-card relative w-full max-w-md rounded-[2rem] border p-7 sm:p-10">
        <Link href="/" className="senso-wordmark block text-center text-2xl">TAPMENU</Link>
        <p className="mt-8 text-center text-[10px] font-semibold tracking-[.25em] text-signal">ACCOUNT SECURITY</p>
        <h1 className="mt-3 text-center font-display text-4xl text-ink">Create your password</h1>
        <p className="mt-3 text-center text-sm leading-7 text-mute">{email || "Complete your secure account setup."}</p>
        <form onSubmit={submit} className="mt-8 grid gap-4">
          <Field label="New password"><Input required type="password" minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={!ready || busy} /></Field>
          <Field label="Confirm password"><Input required type="password" minLength={10} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} disabled={!ready || busy} /></Field>
          {error && <p role="alert" className="rounded-lg border border-signal/25 bg-signal-soft px-3 py-2 text-sm text-signal-deep">{error}</p>}
          <Button type="submit" variant="primary" size="lg" busy={busy} disabled={!ready || busy}>Save password and continue</Button>
        </form>
        <p className="mt-6 text-center text-sm text-mute"><Link href="/login" className="text-brand hover:underline">Back to sign in</Link></p>
      </section>
    </main>
  );
}
