import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

type PayoutDoc = {
  shiftId: string;
  shiftTitle?: string;
  workerUid: string;
  employerUid: string;
  amount: number;
  currency: string;
  status: string;
  mode?: string;
  paidAt?: string;
  createdAt: string;
};

export const getPayoutsForWorker = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required.");
  }

  const workerId = request.auth.uid;
  const db = getFirestore();

  const snapshot = await db
    .collection("payouts")
    .where("workerUid", "==", workerId)
    .get();

  const payouts = snapshot.docs
    .map((doc) => {
    const d = doc.data() as PayoutDoc;
    return {
      id: doc.id,
      shiftId: d.shiftId,
      shiftTitle: d.shiftTitle ?? "",
      amount: d.amount,
      currency: d.currency,
      status: d.status,
      mode: d.mode ?? "mock",
      paidAt: d.paidAt ?? null,
      createdAt: d.createdAt,
    };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);

  return { payouts };
});
