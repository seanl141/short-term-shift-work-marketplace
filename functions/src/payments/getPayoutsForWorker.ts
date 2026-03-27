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

  const uniqueShiftIds = [
    ...new Set(
      snapshot.docs
        .map((doc) => (doc.data() as PayoutDoc).shiftId)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];

  const hourlyRateByShiftId = new Map<string, number | null>();
  if (uniqueShiftIds.length > 0) {
    const shiftRefs = uniqueShiftIds.map((id) => db.collection("shifts").doc(id));
    const shiftSnaps = await db.getAll(...shiftRefs);
    for (const snap of shiftSnaps) {
      if (!snap.exists) {
        hourlyRateByShiftId.set(snap.id, null);
        continue;
      }
      const hr = (snap.data() as { hourlyRate?: unknown }).hourlyRate;
      hourlyRateByShiftId.set(
        snap.id,
        typeof hr === "number" && Number.isFinite(hr) ? hr : null,
      );
    }
  }

  const payouts = snapshot.docs
    .map((doc) => {
    const d = doc.data() as PayoutDoc;
    const hourlyRate = hourlyRateByShiftId.get(d.shiftId) ?? null;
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
      hourlyRate,
    };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);

  return { payouts };
});
