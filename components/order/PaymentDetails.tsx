"use client";

import { useState } from "react";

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
            <dd className="text-right font-mono text-indigo-950">{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export default function PaymentDetails() {
  const [choice, setChoice] = useState("");
  const selected = accounts.find((account) => account.title === choice);

  return (
    <div className="mt-4">
      <p className="text-sm text-indigo-950/70">Choose where to send the balance, then upload the proof of payment.</p>
      <label className="mt-3 block text-sm text-indigo-950/70">
        Payment method
        <select
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
          className="mt-1 w-full rounded-2xl border border-indigo-950/15 bg-white px-3 py-2.5 text-sm text-indigo-950"
        >
          <option value="">Select a payment method</option>
          {accounts.map((account) => (
            <option key={account.title} value={account.title}>
              {account.title}
            </option>
          ))}
          <option value={ALL}>All payment methods</option>
        </select>
      </label>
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
