/**
 * lib/payments-config.ts
 *
 * Central Direct Charge X configuration for Kanoka Home Appliances (SDD v1.7).
 * See Docs/Direct Charge X.md for option definitions.
 */

export type PaymentsOptions = {
  methods: { airtel_money: boolean; tnm_mpamba: boolean; bank_transfer: boolean };
  amount: { mode: "fixed" | "custom"; fixed: number; column: string };
  contact: { email: "optional" | "required"; names: "optional" | "required" };
  windowMinutes: { mobile: number; bank: number };
  trackHours: number;
  lateSuccess: "refund" | "accept_if_free" | "accept_always" | "review";
  failedPayments: "final" | "reopen";
  failedReopenMinutes: number;
  webhooks: "none" | "nudge_with_polling" | "nudge_only";
  alerts: { console: boolean; notify: boolean };
  bankWrongAmountMessage: boolean;
};

export const OPTIONS: PaymentsOptions = {
  methods: { airtel_money: true, tnm_mpamba: true, bank_transfer: true },
  amount: { mode: "custom", fixed: 0, column: "deposit_mwk" },
  contact: { email: "required", names: "required" },
  windowMinutes: { mobile: 5, bank: 10 },
  trackHours: 48, // Level 2: one scheduled daily run via cron-job.org
  lateSuccess: "review",
  failedPayments: "final",
  failedReopenMinutes: 0,
  webhooks: "none", // Flip to "nudge_with_polling" once Paychangu webhook is registered
  alerts: { console: false, notify: false },
  bankWrongAmountMessage: true,
};

export const holdMinutes = (bank: boolean) =>
  bank ? OPTIONS.windowMinutes.bank : OPTIONS.windowMinutes.mobile;

/**
 * Minimum server gap between Paychangu status calls for a single charge.
 * Returns null in `nudge_only` mode (page reads DB only).
 */
export function pageCheckGapMs(): number | null {
  if (OPTIONS.webhooks === "nudge_only") return null;
  return OPTIONS.webhooks === "nudge_with_polling" ? 15_000 : 5_000;
}
