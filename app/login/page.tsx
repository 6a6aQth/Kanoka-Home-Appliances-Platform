"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";

export default function LoginPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    signIn(email || "guest@kanoka.mw");
    router.push("/");
  };

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col justify-center px-6 py-20">
      <div className="mb-10 flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-950">
          <WovenMarkGlyph className="h-7 w-7" />
        </span>
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Welcome back</h1>
        <p className="mt-2 text-sm text-indigo-950/50">Sign in to track orders, warranties and your wishlist.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500"
          />
        </div>
        <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900">
          Sign in <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-indigo-950/50">
        New to Kanoka?{" "}
        <Link href="/signup" className="font-medium text-indigo-950 hover:text-gold-600">Create an account</Link>
      </p>
      <p className="mt-2 text-center text-xs text-indigo-950/30">This sign-in is simulated for the demo — any email works.</p>
    </div>
  );
}
