"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const MESSAGES: Record<string, string> = {
  account_not_linked:
    "This Google email is already registered another way. After we wipe old email/password users, try Google again. If it persists, delete that user in Neon Auth → Users.",
  unable_to_link_account:
    "This Google account could not be linked. Try again with Google, or delete the old user in Neon Auth → Users.",
  oauth_provider_not_found: "Google sign-in is not enabled on this Neon Auth project.",
};

function Banner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const code = searchParams.get("error");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    setMessage(MESSAGES[code] ?? `Sign-in failed (${code.replace(/_/g, " ")}).`);
    const next = new URLSearchParams(searchParams.toString());
    next.delete("error");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [code, pathname, router, searchParams]);

  if (!message) return null;

  return (
    <div className="border-b border-rust/20 bg-rust/10 px-6 py-3 text-center text-sm text-rust">
      {message}{" "}
      <a href="/login" className="font-medium underline underline-offset-2">
        Go to sign in
      </a>
    </div>
  );
}

export default function AuthQueryError() {
  return (
    <Suspense fallback={null}>
      <Banner />
    </Suspense>
  );
}
