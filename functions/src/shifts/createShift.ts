import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { Shift, CreateShiftInput } from "../types/shift";

export const createShift = onCall(async (request) => {
  const db = getFirestore();

  const businessId = request.data.businessId || "test-123";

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
    businessName: request.data.businessName || "Test Business",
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
