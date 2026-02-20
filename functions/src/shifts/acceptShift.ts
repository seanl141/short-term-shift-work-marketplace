import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { UserProfile } from "@shiftmarketplace/shared";

export const acceptShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();

  const workerId = request.auth.uid;
  const { shiftId } = request.data;

  const workerSnapshot = await db.collection("users").doc(workerId).get();
  const workerProfile = workerSnapshot.exists
    ? (workerSnapshot.data() as Partial<UserProfile>)
    : null;
  const assignedWorkerName =
    workerProfile?.fullName?.trim() ||
    (typeof request.auth.token.name === "string" ? request.auth.token.name.trim() : "") ||
    null;

  if (!shiftId || !workerId) {
    throw new HttpsError("invalid-argument", "Missing shiftId or workerId");
  }

  return db.runTransaction(async (transaction) => {
    const shiftRef = db.collection("shifts").doc(shiftId);
    const shiftDoc = await transaction.get(shiftRef);

    if (!shiftDoc.exists) {
      throw new HttpsError("not-found", "Shift does not exist");
    }

    const shift = shiftDoc.data();

    if (shift?.status !== "posted") {
      throw new HttpsError(
        "failed-precondition",
        "Shift is no longer available",
      );
    }

    transaction.update(shiftRef, {
      status: "accepted",
      assignedWorkerId: workerId,
      assignedWorkerName,
      acceptedAt: new Date().toISOString(),
    });

    return {
      success: true,
      message: "Shift accepted",
      shiftId,
    };
  });
});
