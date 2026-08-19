"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { WovenMarkGlyph } from "@/components/brand/WovenMark";
import { deliveryStations } from "@/lib/data";

export default function SignupPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");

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
        <h1 className="mt-6 font-display text-3xl text-indigo-950">Create your account</h1>
        <p className="mt-2 text-sm text-indigo-950/50">Faster checkout, warranty tracking, saved wishlists.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Full name</label>
          <input required placeholder="Chikondi Banda" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500" />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500" />
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Nearest delivery district</label>
          <select className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500">
            {deliveryStations.map((s) => (
              <option key={s.district}>{s.district}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wideish text-indigo-950/50">Password</label>
          <input type="password" required placeholder="••••••••" className="w-full rounded-xl border border-indigo-950/15 bg-ivory px-4 py-3.5 text-sm text-indigo-950 outline-none focus:border-gold-500" />
        </div>
        <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-full bg-indigo-950 py-4 text-sm font-medium tracking-wide text-ivory transition hover:bg-indigo-900">
          Create account <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-8 text-center text-sm text-indigo-950/50">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-indigo-950 hover:text-gold-600">Sign in</Link>
      </p>
    </div>
  );
}
