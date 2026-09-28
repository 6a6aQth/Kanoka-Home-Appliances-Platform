"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";
import { authClient } from "@/lib/auth/client";
import { useAuth } from "@/context/AuthContext";
import { authFailureMessage } from "@/lib/auth/client-errors";
import { safeInternalPath } from "@/lib/auth/safe-next";

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-32 text-center text-sm text-indigo-950/50">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeInternalPath(searchParams.get("next"));
  const { user, isPending } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isPending && user) router.replace(next);
  }, [isPending, user, router, next]);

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
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Welcome back</h1>
        <p className="mt-2 text-sm text-indigo-950/50">Sign in with Google to track orders, warranties and your wishlist.</p>
      </div>

      {error && <p className="mb-5 text-center text-sm text-rust">{error}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => void google()}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900 disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue with Google"}
      </button>

      <p className="mt-8 text-center text-sm text-indigo-950/50">
        New to Kanoka?{" "}
        <Link href={next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`} className="font-medium text-indigo-950 hover:text-gold-600">
          Create an account
        </Link>
      </p>
    </div>
  );
}
