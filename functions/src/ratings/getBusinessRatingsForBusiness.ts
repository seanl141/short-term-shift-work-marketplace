import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { BusinessRating } from "@shiftmarketplace/shared";

export const getBusinessRatingsForBusiness = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const { businessId, limit } =
    (request.data ?? {}) as { businessId?: string; limit?: number };

  const targetBusinessId =
    typeof businessId === "string" && businessId.trim().length > 0 ?
      businessId.trim() :
      request.auth.uid;

  if (targetBusinessId !== request.auth.uid) {
    throw new HttpsError(
      "permission-denied",
      "You can only view your own received ratings.",
    );
  }

  const db = getFirestore();

  const safeLimit =
    typeof limit === "number" && limit > 0 && limit <= 100 ? limit : 50;
  const snapshot = await db
    .collection("businessRatings")
    .where("businessId", "==", targetBusinessId)
    .get();

  const ratings: BusinessRating[] = snapshot.docs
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

