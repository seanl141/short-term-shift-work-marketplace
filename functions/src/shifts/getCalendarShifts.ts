import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const getCalendarShifts = onCall(async (request) => {
  const db = getFirestore();

  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const uid = request.auth.uid;
  const role = request.auth.token.role;

  let query;

  if (role === "worker") {
    query = db.collection("shifts")
      .where("assignedWorkerId", "==", uid);
  } else if (role === "business") {
    query = db.collection("shifts")
      .where("businessId", "==", uid);
  } else {
    throw new HttpsError("permission-denied", "Invalid role");
  }

  const snapshot = await query.get();
  const shifts = snapshot.docs.map(doc => doc.data());

  return { shifts };
});
