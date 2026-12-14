"use client";

import { DirectChargeForm, type StartChargeInput, type StartChargeResult } from "./DirectChargeForm";

export { DirectChargeForm };
export type { StartChargeInput, StartChargeResult };

export function MobileMoneyForm(props: {
  payLabel?: string;
  fieldId: string;
  reassurance?: string;
  statusUrlBase?: string;
  startCharge: (input: any) => Promise<any>;
  onSuccess?: () => void;
  onCancel?: () => void;
  onRetryNewOrder?: () => void;
  resumeChargeId?: string | null;
  disabled?: boolean;
  disabledReason?: string;
  tone?: "light" | "navy";
  orderNumber?: string;
  exactAmountMwk?: number;
}) {
  return <DirectChargeForm {...props} />;
}
