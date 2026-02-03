import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const acceptShift = onCall(async (request) => {
  const db = getFirestore();

  const { shiftId, workerId } = request.data;

  // Implement this from (auth: request.auth?.uid) later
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
      acceptedAt: new Date().toISOString(),
    });

    return {
      success: true,
      message: "Shift accepted",
      shiftId,
    };
  });
});
