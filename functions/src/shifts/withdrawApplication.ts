import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftApplication, UserProfile } from "@shiftmarketplace/shared";

/**
 * Worker withdraws a pending application (before accept/reject).
 */
export const withdrawApplication = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const shiftId =
    typeof request.data?.shiftId === "string" ? request.data.shiftId.trim() : "";
  if (!shiftId) {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  const db = getFirestore();
  const workerSnapshot = await db.collection("users").doc(workerId).get();
  const workerProfile = workerSnapshot.exists ?
    (workerSnapshot.data() as Partial<UserProfile>) :
    null;

  if (workerProfile?.role !== "worker") {
    throw new HttpsError(
      "permission-denied",
      "Only workers can withdraw applications.",
    );
  }

  const nowIso = new Date().toISOString();

  const snap = await db
    .collection("shiftApplications")
    .where("shiftId", "==", shiftId)
    .where("workerId", "==", workerId)
    .limit(1)
    .get();

  if (snap.empty) {
    throw new HttpsError("not-found", "No application found for this shift.");
  }

  const appDoc = snap.docs[0];
  const app = appDoc.data() as ShiftApplication;

  if (app.status !== "pending") {
    throw new HttpsError(
      "failed-precondition",
      "Only pending applications can be withdrawn.",
    );
  }

  await appDoc.ref.update({
    status: "withdrawn",
    reviewedAt: nowIso,
  });

  return {
    success: true,
    message: "Application withdrawn.",
    applicationId: appDoc.id,
    shiftId,
  };
});
