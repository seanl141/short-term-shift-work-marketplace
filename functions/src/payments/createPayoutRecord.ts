import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

const db = getFirestore();

export const createPayoutRecord = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const { shiftId, workerUid, employerUid, amount, currency } = request.data ?? {};

  if (!shiftId || !workerUid || !employerUid || !amount || !currency) {
    throw new HttpsError("invalid-argument", "Missing required fields");
  }

  const payoutRef = db.collection("payouts").doc();

  const record = {
    shiftId: String(shiftId),
    workerUid: String(workerUid),
    employerUid: String(employerUid),
    amount: Number(amount), // cents
    currency: String(currency),
    status: "pending" as const,
    mode: "mock" as const,
    stripeTransferId: null as string | null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await payoutRef.set(record);

  return { payoutId: payoutRef.id, record };
});
