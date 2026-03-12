import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type {
  Shift,
  RateBusinessForShiftInput,
} from "@shiftmarketplace/shared";

const MIN_RATING = 1;
const MAX_RATING = 5;

export const rateBusinessForShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const input = request.data as RateBusinessForShiftInput | undefined;

  if (!input?.shiftId || typeof input.shiftId !== "string") {
    throw new HttpsError("invalid-argument", "Missing or invalid shiftId.");
  }

  const rating =
    typeof input.rating === "number" ? input.rating : Number(input.rating);
  if (!Number.isFinite(rating) || rating < MIN_RATING || rating > MAX_RATING) {
    throw new HttpsError(
      "invalid-argument",
      `rating must be a number between ${MIN_RATING} and ${MAX_RATING}.`,
    );
  }

  const comment =
    input.comment != null && input.comment !== ""
      ? String(input.comment).trim().slice(0, 500)
      : null;

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(input.shiftId);
  const shiftSnap = await shiftRef.get();

  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftSnap.data() as Shift;

  if (shift.assignedWorkerId !== workerId) {
    throw new HttpsError(
      "permission-denied",
      "You were not assigned to this shift.",
    );
  }

  if (shift.status !== "completed") {
    throw new HttpsError(
      "failed-precondition",
      "You can only rate a business after the shift is completed.",
    );
  }

  const businessId = shift.businessId;
  if (!businessId) {
    throw new HttpsError(
      "failed-precondition",
      "This shift has no associated business to rate.",
    );
  }

  // Check for existing rating in businessRatings collection
  const existing = await db
    .collection("businessRatings")
    .where("shiftId", "==", input.shiftId)
    .where("workerId", "==", workerId)
    .limit(1)
    .get();

  if (!existing.empty) {
    throw new HttpsError(
      "already-exists",
      "You have already rated the business for this shift.",
    );
  }

  const nowIso = new Date().toISOString();
  const ratingRef = db.collection("businessRatings").doc();
  await ratingRef.set({
    shiftId: input.shiftId,
    businessId,
    workerId,
    rating: Math.round(rating),
    comment: comment ?? null,
    createdAt: nowIso,
  });

  return {
    success: true,
    ratingId: ratingRef.id,
    shiftId: input.shiftId,
    businessId,
    rating: Math.round(rating),
  };
});
