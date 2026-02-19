import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const getShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const { status, limit = 25 } = request.data || {};

  let query = db.collection("shifts").orderBy("createdAt", "desc").limit(limit);

  if (status) {
    query = query.where("status", "==", status);
  }

  const snapshot = await query.get();

  const shifts = snapshot.docs.map((doc) => doc.data());

  return { shifts };
});
