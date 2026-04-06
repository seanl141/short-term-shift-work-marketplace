import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

const db = getFirestore();

export const markPayoutPaid = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const { payoutId } = request.data ?? {};
  if (!payoutId) {
    throw new HttpsError("invalid-argument", "Missing payoutId");
  }

  const ref = db.collection("payouts").doc(String(payoutId));
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "Payout not found");
  }

  await ref.set(
    { status: "paid", paidAt: new Date().toISOString() },
    { merge: true },
  );

  return { payoutId: String(payoutId), status: "paid" };
});
