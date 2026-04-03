import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import {
  Shift,
  CreateShiftInput,
  UserProfile,
  validateShiftStartTimeWindow,
  validateShiftScheduleBounds,
} from "@shiftmarketplace/shared";

export const createShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const db = getFirestore();

  const businessId = request.auth.uid;
  const userSnapshot = await db.collection("users").doc(businessId).get();
  const userProfile = userSnapshot.exists
    ? (userSnapshot.data() as Partial<UserProfile>)
    : null;

  if (userProfile?.role && userProfile.role !== "business") {
    throw new HttpsError(
      "permission-denied",
      "Only business accounts can create shifts.",
    );
  }

  const businessName =
    userProfile?.businessName?.trim() ||
    userProfile?.fullName?.trim() ||
    (typeof request.auth.token.name === "string" ? request.auth.token.name.trim() : "") ||
    "Unknown business";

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

  const startWindow = validateShiftStartTimeWindow(input.startTime);
  if (!startWindow.ok) {
    throw new HttpsError("invalid-argument", startWindow.message);
  }

  const schedule = validateShiftScheduleBounds(input.startTime, input.endTime);
  if (!schedule.ok) {
    throw new HttpsError("invalid-argument", schedule.message);
  }

  const shiftRef = db.collection("shifts").doc();

  const shift: Shift = {
    id: shiftRef.id,
    businessId,
    businessName,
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
