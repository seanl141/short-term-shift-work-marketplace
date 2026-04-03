import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { countNoShowsLast30Days } from "./noShowCountLast30Days";

export const getMyNoShowCount30d = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();
  const count = await countNoShowsLast30Days(db, request.auth.uid);

  return { count };
});
