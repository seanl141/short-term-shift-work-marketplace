import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftRating } from "@shiftmarketplace/shared";

export const getRatingsForShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { shiftIds } = (request.data ?? {}) as { shiftIds?: string[] };

  if (!Array.isArray(shiftIds) || shiftIds.length === 0) {
    return { ratings: [] };
  }

  const validIds = shiftIds.filter(
    (id): id is string => typeof id === "string" && id.length > 0,
  );
  if (validIds.length === 0) {
    return { ratings: [] };
  }

  const db = getFirestore();

  const snapshot = await db
    .collection("ratings")
    .where("businessId", "==", businessId)
    .where("shiftId", "in", validIds.slice(0, 10))
    .get();

  const ratings: ShiftRating[] = snapshot.docs.map((doc) => {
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
  });

  if (validIds.length <= 10) {
    return { ratings };
  }

  const remaining = validIds.slice(10);
  const batchSize = 10;
  for (let i = 0; i < remaining.length; i += batchSize) {
    const chunk = remaining.slice(i, i + batchSize);
    const next = await db
      .collection("ratings")
      .where("businessId", "==", businessId)
      .where("shiftId", "in", chunk)
      .get();
    for (const doc of next.docs) {
      const d = doc.data();
      ratings.push({
        id: doc.id,
        shiftId: d.shiftId,
        businessId: d.businessId,
        workerId: d.workerId,
        rating: d.rating ?? 0,
        comment: d.comment ?? null,
        createdAt: d.createdAt ?? "",
      });
    }
  }

  return { ratings };
});
