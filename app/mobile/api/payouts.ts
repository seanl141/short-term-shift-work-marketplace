import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

export type PayoutItem = {
  id: string;
  shiftId: string;
  shiftTitle: string;
  amount: number;
  currency: string;
  status: string;
  mode: string;
  paidAt: string | null;
  createdAt: string;
  /** Shift hourly rate (€/hr) when shift doc exists; used for earnings filters. */
  hourlyRate?: number | null;
};

export type WorkerPayoutSummary = {
  paidTotalCents: number;
  pendingTotalCents: number;
  paidCount: number;
  pendingCount: number;
};

/** Amount is stored in minor units (e.g. cents). */
export function formatPayoutCurrency(
  amountCents: number,
  currency: string,
): string {
  const code = (currency || "EUR").toUpperCase();
  const value = (amountCents / 100).toFixed(2);
  if (code === "EUR") return `€${value}`;
  return `${code} ${value}`;
}

export function summarizeWorkerPayouts(
  payouts: PayoutItem[],
): WorkerPayoutSummary {
  let paidTotalCents = 0;
  let pendingTotalCents = 0;
  let paidCount = 0;
  let pendingCount = 0;
  for (const p of payouts) {
    if (p.status === "paid") {
      paidTotalCents += p.amount;
      paidCount += 1;
    } else {
      pendingTotalCents += p.amount;
      pendingCount += 1;
    }
  }
  return {
    paidTotalCents,
    pendingTotalCents,
    paidCount,
    pendingCount,
  };
}

export function sortPayoutsNewestFirst(payouts: PayoutItem[]): PayoutItem[] {
  return [...payouts].sort((a, b) => {
    const ta = new Date(a.paidAt ?? a.createdAt).getTime();
    const tb = new Date(b.paidAt ?? b.createdAt).getTime();
    const na = Number.isNaN(ta) ? 0 : ta;
    const nb = Number.isNaN(tb) ? 0 : tb;
    return nb - na;
  });
}

export async function getPayoutsForWorker(): Promise<PayoutItem[]> {
  const fn = httpsCallable<unknown, { payouts: PayoutItem[] }>(
    functions,
    "getPayoutsForWorker",
  );
  const res = await fn({});
  return res.data.payouts;
}
