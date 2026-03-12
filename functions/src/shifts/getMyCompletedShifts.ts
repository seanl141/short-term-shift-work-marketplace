import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const getMyCompletedShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const db = getFirestore();

  const snapshot = await db
    .collection("shifts")
    .where("assignedWorkerId", "==", workerId)
    .where("status", "==", "completed")
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();

  const shifts = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data(),
  }));

  return { shifts };
});
