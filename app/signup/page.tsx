"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";
import { authClient } from "@/lib/auth/client";
import { useAuth } from "@/context/AuthContext";
import { DISTRICTS } from "@/lib/districts";
import type { District } from "@/lib/types";
import { authFailureMessage } from "@/lib/auth/client-errors";
import PasswordField from "@/components/auth/PasswordField";
import { safeInternalPath } from "@/lib/auth/safe-next";

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="py-32 text-center text-sm text-indigo-950/50">Loading…</div>}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const { user, isPending } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeInternalPath(searchParams.get("next"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [district, setDistrict] = useState<District>(DISTRICTS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isPending && user) router.replace(next);
  }, [isPending, user, router, next]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { error: authError } = await authClient.signUp.email({ email, password, name });
      if (authError) {
        setError(authFailureMessage(authError, "Could not create account"));
        return;
      }
      await fetch("/api/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ district, authProvider: "email" }),
      });
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(authFailureMessage(err, "Could not create account. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    setBusy(true);
    try {
      await authClient.signIn.social({ provider: "google", callbackURL: next });
    } catch (err) {
      setError(authFailureMessage(err, "Google sign-in is not available. Enable Google on the Neon Auth project."));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-6 py-20">
      <div className="mb-10 flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
          <WovenMarkGlyph className="h-7 w-7" />
        </span>
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Create your account</h1>
        <p className="mt-2 text-sm text-indigo-950/50">Faster checkout, warranty tracking, saved wishlists.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Full name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Chikondi Banda"
            className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Email</label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">
            Nearest delivery district
          </label>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value as District)}
            className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
          >
            {DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <PasswordField value={password} onChange={setPassword} minLength={8} autoComplete="new-password" />
        {error && <p className="text-sm text-rust">{error}</p>}
        <p className="text-xs leading-relaxed text-indigo-950/45">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="font-medium text-indigo-950 hover:text-gold-600">
            Terms of Sale
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-medium text-indigo-950 hover:text-gold-600">
            Privacy Policy
          </Link>
          .
        </p>
        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Create account <ArrowRight className="h-4 w-4" /></>}
        </button>
      </form>

      <button
        type="button"
        disabled={busy}
        onClick={() => void google()}
        className="mt-4 w-full rounded-full border border-indigo-950/15 py-4 text-sm font-medium text-indigo-950 transition hover:border-gold-500 disabled:opacity-60"
      >
        Continue with Google
      </button>

      <p className="mt-8 text-center text-sm text-indigo-950/50">
        Already have an account?{" "}
        <Link href={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="font-medium text-indigo-950 hover:text-gold-600">
          Sign in
        </Link>
      </p>
    </div>
  );
}
