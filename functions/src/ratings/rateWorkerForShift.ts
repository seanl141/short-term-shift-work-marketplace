import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Shift, RateWorkerForShiftInput } from "@shiftmarketplace/shared";

const MIN_RATING = 1;
const MAX_RATING = 5;

export const rateWorkerForShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const input = request.data as RateWorkerForShiftInput | undefined;

  if (!input?.shiftId || typeof input.shiftId !== "string") {
    throw new HttpsError("invalid-argument", "Missing or invalid shiftId.");
  }

  const rating = typeof input.rating === "number" ? input.rating : Number(input.rating);
  if (!Number.isFinite(rating) || rating < MIN_RATING || rating > MAX_RATING) {
    throw new HttpsError(
      "invalid-argument",
      `rating must be a number between ${MIN_RATING} and ${MAX_RATING}.`,
    );
  }

  const comment =
    input.comment != null && input.comment !== "" ?
      String(input.comment).trim().slice(0, 500) :
      null;

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(input.shiftId);
  const shiftSnap = await shiftRef.get();

  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftSnap.data() as Shift;
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }
  if (shift.status !== "completed") {
    throw new HttpsError(
      "failed-precondition",
      "You can only rate a worker after the shift is completed.",
    );
  }

  const workerId = shift.assignedWorkerId;
  if (!workerId) {
    throw new HttpsError(
      "failed-precondition",
      "This shift has no assigned worker to rate.",
    );
  }

  const existing = await db
    .collection("ratings")
    .where("shiftId", "==", input.shiftId)
    .limit(1)
    .get();

  if (!existing.empty) {
    throw new HttpsError(
      "already-exists",
      "This shift has already been rated. You cannot rate the same shift twice.",
    );
  }

  const nowIso = new Date().toISOString();
  const ratingRef = db.collection("ratings").doc();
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
    workerId,
    rating: Math.round(rating),
  };
});
