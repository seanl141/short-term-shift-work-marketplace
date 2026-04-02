import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore, type Query } from "firebase-admin/firestore";

const MAX_LIMIT = 200;

export const getShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const raw = request.data || {};
  const status =
    typeof raw.status === "string" && raw.status.length > 0
      ? raw.status
      : undefined;
  const mine = raw.mine === true;
  const parsedLimit = Number(raw.limit);
  const limit = Math.min(
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.floor(parsedLimit)
      : 25,
    MAX_LIMIT,
  );

  let query: Query = db.collection("shifts");

  if (mine) {
    const role = request.auth.token.role as string | undefined;
    if (role === "worker") {
      query = query.where("assignedWorkerId", "==", request.auth.uid);
    } else {
      // business (or unset role): all shifts this account created
      query = query.where("businessId", "==", request.auth.uid);
    }
  }

  if (status) {
    query = query.where("status", "==", status);
  }

  query = query.orderBy("createdAt", "desc").limit(limit);

  const snapshot = await query.get();

  const shifts = snapshot.docs.map((doc) => ({
    ...doc.data(),
    id: doc.id,
  }));

  return { shifts };
});
