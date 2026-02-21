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
};

export async function getPayoutsForWorker(): Promise<PayoutItem[]> {
  const fn = httpsCallable<unknown, { payouts: PayoutItem[] }>(
    functions,
    "getPayoutsForWorker",
  );
  const res = await fn({});
  return res.data.payouts;
}
