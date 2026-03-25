import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftRating } from "@shiftmarketplace/shared";

export const getWorkerRatingsForWorker = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const { workerId, limit } =
    (request.data ?? {}) as { workerId?: string; limit?: number };

  if (!workerId || typeof workerId !== "string") {
    throw new HttpsError("invalid-argument", "workerId is required.");
  }

  if (workerId !== request.auth.uid) {
    throw new HttpsError(
      "permission-denied",
      "You can only view your own received ratings.",
    );
  }

  const db = getFirestore();

  const safeLimit =
    typeof limit === "number" && limit > 0 && limit <= 100 ? limit : 50;
  const snapshot = await db
    .collection("ratings")
    .where("workerId", "==", workerId)
    .get();

  const ratings: ShiftRating[] = snapshot.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        shiftId: d.shiftId,
        businessId: d.businessId,
        workerId: d.workerId,
        rating: d.rating ?? 0,
        comment: d.comment ?? null,
        createdAt: d.createdAt ?? "",
      };
    })
    .sort((a, b) => {
      const at = Date.parse(a.createdAt);
      const bt = Date.parse(b.createdAt);
      const av = Number.isNaN(at) ? 0 : at;
      const bv = Number.isNaN(bt) ? 0 : bt;
      return bv - av;
    })
    .slice(0, safeLimit);

  return { ratings };
});

