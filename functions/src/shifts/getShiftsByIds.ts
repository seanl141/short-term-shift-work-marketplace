import { HttpsError, onCall } from "firebase-functions/v2/https";
import { FieldPath, getFirestore } from "firebase-admin/firestore";

export const getShiftsByIds = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const { shiftIds } = (request.data ?? {}) as { shiftIds?: unknown };
  if (!Array.isArray(shiftIds)) {
    throw new HttpsError("invalid-argument", "shiftIds must be an array.");
  }

  const ids = shiftIds
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim());

  if (ids.length === 0) return { shifts: [] };

  const unique = Array.from(new Set(ids)).slice(0, 50);
  const db = getFirestore();
  const uid = request.auth.uid;

  // Firestore "in" queries are limited to 10 items.
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 10) chunks.push(unique.slice(i, i + 10));

  const snapshots = await Promise.all(
    chunks.map((chunk) =>
      db.collection("shifts").where(FieldPath.documentId(), "in", chunk).get(),
    ),
  );

  const shifts = snapshots
    .flatMap((s) => s.docs)
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    // Only return shifts that are relevant to the caller.
    .filter((s) => {
      const businessId = typeof (s as any).businessId === "string" ? (s as any).businessId : "";
      const assignedWorkerId =
        typeof (s as any).assignedWorkerId === "string" ? (s as any).assignedWorkerId : "";
      return businessId === uid || assignedWorkerId === uid;
    });

  return { shifts };
});

