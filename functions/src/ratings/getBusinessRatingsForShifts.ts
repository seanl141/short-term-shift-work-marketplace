import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const getBusinessRatingsForShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const input = request.data as { shiftIds?: string[] } | undefined;

  if (
    !input?.shiftIds ||
    !Array.isArray(input.shiftIds) ||
    input.shiftIds.length === 0
  ) {
    return { ratings: [] };
  }

  // Firestore "in" queries support max 30 items
  const ids = input.shiftIds.slice(0, 30);

  const db = getFirestore();
  const snapshot = await db
    .collection("businessRatings")
    .where("shiftId", "in", ids)
    .get();

  const ratings = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  return { ratings };
});
