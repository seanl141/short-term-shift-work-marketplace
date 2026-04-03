import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  getFirestore,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";

const LIMIT = 50;

function docToShift(doc: QueryDocumentSnapshot) {
  return { id: doc.id, ...doc.data() };
}

export const getMyCompletedShifts = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const workerId = request.auth.uid;
  const db = getFirestore();

  const [
    completedSnap,
    noShowSnap,
    businessCancelledSnap,
    excusedSnap,
  ] = await Promise.all([
    db
      .collection("shifts")
      .where("assignedWorkerId", "==", workerId)
      .where("status", "==", "completed")
      .orderBy("createdAt", "desc")
      .limit(LIMIT)
      .get(),
    db
      .collection("shifts")
      .where("assignedWorkerId", "==", workerId)
      .where("status", "==", "cancelled_no_show")
      .orderBy("createdAt", "desc")
      .limit(LIMIT)
      .get(),
    db
      .collection("shifts")
      .where("assignedWorkerId", "==", workerId)
      .where("status", "==", "cancelled")
      .orderBy("createdAt", "desc")
      .limit(LIMIT)
      .get(),
    db
      .collection("shifts")
      .where("assignedWorkerId", "==", workerId)
      .where("status", "==", "cancelled_by_worker_excused")
      .orderBy("createdAt", "desc")
      .limit(LIMIT)
      .get(),
  ]);

  const merged = [
    ...completedSnap.docs.map(docToShift),
    ...noShowSnap.docs.map(docToShift),
    ...businessCancelledSnap.docs.map(docToShift),
    ...excusedSnap.docs.map(docToShift),
  ];

  merged.sort(
    (a, b) =>
      new Date(
        String((b as { createdAt?: string }).createdAt ?? 0),
      ).getTime() -
      new Date(
        String((a as { createdAt?: string }).createdAt ?? 0),
      ).getTime(),
  );

  const shifts = merged.slice(0, LIMIT);

  return { shifts };
});
