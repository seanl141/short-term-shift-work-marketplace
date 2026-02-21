import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftApplication } from "@shiftmarketplace/shared";

export const rejectApplication = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { applicationId } = request.data ?? {};

  if (!applicationId || typeof applicationId !== "string") {
    throw new HttpsError("invalid-argument", "Missing applicationId.");
  }

  const db = getFirestore();
  const now = new Date().toISOString();

  const appRef = db.collection("shiftApplications").doc(applicationId);
  const appDoc = await appRef.get();

  if (!appDoc.exists) {
    throw new HttpsError("not-found", "Application not found.");
  }

  const app = appDoc.data() as ShiftApplication;
  if (app.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }
  if (app.status !== "pending") {
    throw new HttpsError(
      "failed-precondition",
      "This application has already been reviewed.",
    );
  }

  await appRef.update({
    status: "rejected",
    reviewedAt: now,
  });

  return {
    success: true,
    message: "Application rejected.",
    applicationId,
  };
});
