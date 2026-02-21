import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ShiftApplication, Shift } from "@shiftmarketplace/shared";

export const acceptApplication = onCall(async (request) => {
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

  return db.runTransaction(async (transaction) => {
    // All reads must happen before any write in a Firestore transaction.

    const appRef = db.collection("shiftApplications").doc(applicationId);
    const appDoc = await transaction.get(appRef);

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

    const shiftRef = db.collection("shifts").doc(app.shiftId);
    const shiftDoc = await transaction.get(shiftRef);
    if (!shiftDoc.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }
    const shift = shiftDoc.data() as Shift;
    if (shift.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You do not own this shift.");
    }
    if (shift.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Shift is no longer open for applications.",
      );
    }

    const otherAppsSnapshot = await transaction.get(
      db
        .collection("shiftApplications")
        .where("shiftId", "==", app.shiftId)
        .where("status", "==", "pending"),
    );

    // All reads done; now perform all writes.
    transaction.update(appRef, {
      status: "accepted",
      reviewedAt: now,
    });

    transaction.update(shiftRef, {
      status: "accepted",
      assignedWorkerId: app.workerId,
      assignedWorkerName: app.workerName,
      acceptedAt: now,
    });

    otherAppsSnapshot.docs.forEach((doc) => {
      if (doc.id !== applicationId) {
        transaction.update(doc.ref, { status: "rejected", reviewedAt: now });
      }
    });

    return {
      success: true,
      message: "Application accepted.",
      shiftId: app.shiftId,
      applicationId,
    };
  });
});
