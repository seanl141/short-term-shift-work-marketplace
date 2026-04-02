import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Shift } from "@shiftmarketplace/shared";

/**
 * Business withdraws an open (posted) shift before it is filled.
 * Pending applications are marked cancelled_by_business; rejected apps are unchanged.
 */
export const cancelPostedShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const shiftId =
    typeof request.data?.shiftId === "string" ? request.data.shiftId.trim() : "";
  if (!shiftId) {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(shiftId);
  const nowIso = new Date().toISOString();

  await db.runTransaction(async (transaction) => {
    const shiftSnap = await transaction.get(shiftRef);
    if (!shiftSnap.exists) {
      throw new HttpsError("not-found", "Shift not found.");
    }

    const shift = shiftSnap.data() as Shift;
    if (shift.businessId !== businessId) {
      throw new HttpsError("permission-denied", "You do not own this shift.");
    }
    if (shift.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Only open shifts can be cancelled this way.",
      );
    }

    const appsSnap = await transaction.get(
      db.collection("shiftApplications").where("shiftId", "==", shiftId),
    );

    const accepted = appsSnap.docs.some(
      (d) => (d.data().status as string) === "accepted",
    );
    if (accepted) {
      throw new HttpsError(
        "failed-precondition",
        "This shift has an accepted worker. Use the standard cancel flow for filled shifts.",
      );
    }

    transaction.update(shiftRef, { status: "cancelled" });

    appsSnap.docs.forEach((doc) => {
      const st = doc.data().status as string;
      if (st === "pending") {
        transaction.update(doc.ref, {
          status: "cancelled_by_business",
          reviewedAt: nowIso,
        });
      }
    });
  });

  return {
    success: true,
    message: "Shift cancelled.",
    shiftId,
  };
});
