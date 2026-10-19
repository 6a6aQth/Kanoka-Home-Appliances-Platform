"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const accounts: { title: string; lines: [string, string][] }[] = [
  {
    title: "Standard Bank",
    lines: [
      ["Account name", "Gift Kondwawaka Saka"],
      ["Account number", "9100008595809"],
      ["Number", "0881839558"],
    ],
  },
  {
    title: "National Bank",
    lines: [["Account number", "1008477155"]],
  },
  {
    title: "FCB",
    lines: [
      ["Account name", "Gift Saka"],
      ["Account number", "0003510005486"],
      ["Number", "0881839558"],
    ],
  },
  {
    title: "NBS Bank",
    lines: [
      ["Name", "Gift Saka"],
      ["Account number", "25131206"],
      ["Branch", "Blantyre"],
    ],
  },
  {
    title: "Centenary Bank",
    lines: [
      ["Account name", "KANOKA GROUP"],
      ["Account type", "Business savings"],
      ["Account number", "5045404835020"],
    ],
  },
  {
    title: "Airtel Money",
    lines: [
      ["Name", "Gift Saka"],
      ["Number", "0984424735"],
    ],
  },
  {
    title: "Mpamba",
    lines: [
      ["Name", "Sylvester Gondwe"],
      ["Number", "0881839558"],
    ],
  },
];

const ALL = "all";

function AccountCard({ account }: { account: (typeof accounts)[number] }) {
  return (
    <li className="rounded-2xl border border-indigo-950/10 bg-ivory px-4 py-3">
      <p className="text-sm font-medium text-indigo-950">{account.title}</p>
      <dl className="mt-2 space-y-1">
        {account.lines.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 text-sm">
            <dt className="text-indigo-950/50">{label}</dt>
            <dd className="min-w-0 break-all text-right font-mono text-indigo-950">{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export default function PaymentDetails() {
  const [choice, setChoice] = useState("");
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = accounts.find((account) => account.title === choice);
  const label = choice === ALL ? "All payment methods" : selected?.title ?? "Select a payment method";

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (value: string) => {
    setChoice(value);
    setOpen(false);
  };

  return (
    <div className="mt-4 min-w-0">
      <p className="text-sm text-indigo-950/70">Choose where to send the balance, then upload the proof of payment.</p>
      <div ref={menuRef} className="relative mt-3 min-w-0">
        <p className="text-sm text-indigo-950/70">Payment method</p>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="mt-1 flex w-full items-center justify-between gap-3 rounded-2xl border border-indigo-950/15 bg-white px-3 py-2.5 text-left text-sm text-indigo-950"
        >
          <span className="min-w-0 truncate">{label}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-indigo-950/50 transition ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <ul
            role="listbox"
            className="absolute left-0 right-0 z-30 mt-1 max-h-52 overflow-y-auto rounded-2xl border border-indigo-950/10 bg-white py-1 shadow-xl"
          >
            <li>
              <button type="button" onClick={() => pick("")} className="block w-full px-3 py-2.5 text-left text-sm text-indigo-950 hover:bg-indigo-950/5">
                Select a payment method
              </button>
            </li>
            {accounts.map((account) => (
              <li key={account.title}>
                <button
                  type="button"
                  onClick={() => pick(account.title)}
                  className="block w-full px-3 py-2.5 text-left text-sm text-indigo-950 hover:bg-indigo-950/5"
                >
                  {account.title}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={() => pick(ALL)} className="block w-full px-3 py-2.5 text-left text-sm text-indigo-950 hover:bg-indigo-950/5">
                All payment methods
              </button>
            </li>
          </ul>
        )}
      </div>
      {selected && (
        <ul className="mt-3">
          <AccountCard account={selected} />
        </ul>
      )}
      {choice === ALL && (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {accounts.map((account) => (
            <AccountCard key={account.title} account={account} />
          ))}
        </ul>
      )}
    </div>
  );
}
