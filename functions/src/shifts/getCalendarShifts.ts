import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";

export const getCalendarShifts = onCall(async (request) => {
  const db = getFirestore();

  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const uid = request.auth.uid;
  const userSnap = await db.collection("users").doc(uid).get();
  const profileRole = userSnap.exists ? userSnap.data()?.role : undefined;
  const tokenRole = request.auth.token.role as string | undefined;

  const isWorkerScope =
    profileRole === "worker" ||
    (profileRole !== "business" && tokenRole === "worker");

  const query = isWorkerScope
    ? db.collection("shifts").where("assignedWorkerId", "==", uid)
    : db.collection("shifts").where("businessId", "==", uid);

  const snapshot = await query.get();
  const shifts = snapshot.docs
    .map((doc) => doc.data())
    .filter((row) => {
      const r = row as { businessId?: string; assignedWorkerId?: string };
      return isWorkerScope
        ? r.assignedWorkerId === uid
        : r.businessId === uid;
    });

  return { shifts };
});
