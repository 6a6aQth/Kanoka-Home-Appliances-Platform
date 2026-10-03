"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardList, MapPin, ShieldCheck, Star } from "lucide-react";
import AccountBackdrop from "@/components/account/AccountBackdrop";
import AccountReviews from "@/components/account/AccountReviews";
import AccountWarranties from "@/components/account/AccountWarranties";
import BrandLoader from "@/components/ui/BrandLoader";
import { useAuth } from "@/context/AuthContext";
import { loginHref } from "@/lib/auth/safe-next";

const linkCards = [
  {
    href: "/orders",
    title: "Orders",
    description: "Track an order, or open one you already placed.",
    icon: ClipboardList,
  },
  {
    href: "/account/address",
    title: "Your address",
    description: "The station you collect from.",
    icon: MapPin,
  },
] as const;

const panelCards = [
  {
    id: "warranties" as const,
    title: "Warranties",
    description: "Register a serial for the 3-month technical warranty once the order is ready for collection.",
    icon: ShieldCheck,
  },
  {
    id: "reviews" as const,
    title: "Reviews",
    description: "Rate a product from an order that is ready for collection.",
    icon: Star,
  },
];

export default function AccountPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isPending, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [panel, setPanel] = useState<"warranties" | "reviews" | null>(null);

  useEffect(() => {
    if (isPending || user) return;
    router.replace(loginHref(pathname));
  }, [isPending, user, router, pathname]);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
    } finally {
      setSigningOut(false);
    }
  };

  if (isPending || !user) {
    return <BrandLoader label="Loading account" />;
  }

  return (
    <div className="relative min-h-[calc(100dvh-6rem)] overflow-hidden bg-indigo-950">
      <AccountBackdrop />
      <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-6rem)] max-w-5xl flex-col justify-center px-6 py-14 lg:px-10">
        <div className="flex flex-col gap-3 rounded-2xl border border-indigo-950/10 bg-white px-4 py-4 text-indigo-950 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow text-indigo-950/50">Account</p>
            <h1 className="mt-1 font-display text-2xl leading-tight sm:text-3xl">Your account</h1>
            <p className="mt-1 truncate text-sm text-indigo-950/70">
              {user.name}
              <span className="text-indigo-950/45"> · {user.email}</span>
            </p>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-full bg-indigo-950 px-5 py-2.5 text-sm font-medium text-ivory transition hover:bg-indigo-900 disabled:opacity-60 sm:self-center"
          >
            {signingOut ? (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-ivory/30 border-t-ivory" aria-hidden />
            ) : null}
            {signingOut ? "Signing out" : "Sign out"}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-4 lg:gap-4">
          <AccountLinkCard {...linkCards[0]} />
          {panelCards.map((card) => (
            <AccountPanelCard
              key={card.id}
              title={card.title}
              description={card.description}
              icon={card.icon}
              open={panel === card.id}
              onToggle={() => setPanel((current) => (current === card.id ? null : card.id))}
            />
          ))}
          <AccountLinkCard {...linkCards[1]} />
        </div>

        {panel === "warranties" && <AccountWarranties />}
        {panel === "reviews" && <AccountReviews />}
      </div>
    </div>
  );
}

const cardClass = (active = false) =>
  `flex h-full min-w-0 flex-col rounded-2xl border bg-white p-6 text-left transition hover:border-gold-500 ${
    active ? "border-gold-500" : "border-indigo-950/10"
  }`;

function AccountLinkCard({
  href,
  title,
  description,
  icon: Icon,
}: {
  href: string;
  title: string;
  description: string;
  icon: typeof ClipboardList;
}) {
  return (
    <Link href={href} className={cardClass()}>
      <CardBody icon={Icon} title={title} description={description} />
    </Link>
  );
}

function AccountPanelCard({
  title,
  description,
  icon,
  open,
  onToggle,
}: {
  title: string;
  description: string;
  icon: typeof ClipboardList;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className={`w-full ${cardClass(open)}`}>
      <CardBody icon={icon} title={title} description={description} />
    </button>
  );
}

function CardBody({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof ClipboardList;
  title: string;
  description: string;
}) {
  return (
    <>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-150 text-indigo-950">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-4 font-display text-xl text-indigo-950">{title}</p>
      <p className="mt-1 text-sm text-indigo-950/55">{description}</p>
    </>
  );
}
