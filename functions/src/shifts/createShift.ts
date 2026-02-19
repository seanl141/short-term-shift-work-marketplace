import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { Shift, CreateShiftInput } from "@shiftmarketplace/shared";

export const createShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();

  const businessId = request.auth.uid;
  const businessName = request.auth.token.name || "Unknown Business";

  const input: CreateShiftInput = request.data;

  if (
    !input.title ||
    !input.location ||
    !input.startTime ||
    !input.endTime ||
    !input.hourlyRate
  ) {
    throw new HttpsError("invalid-argument", "Missing required fields");
  }

  const shiftRef = db.collection("shifts").doc();

  const shift: Shift = {
    id: shiftRef.id,
    businessId,
    businessName: businessName,
    title: input.title,
    description: input.description || "",
    location: input.location,
    hourlyRate: input.hourlyRate,
    startTime: input.startTime,
    endTime: input.endTime,
    requiredSkills: input.requiredSkills || [],
    status: "posted",
    createdAt: new Date().toISOString(),
  };

  await shiftRef.set(shift);

  return { shift, success: true };
});
