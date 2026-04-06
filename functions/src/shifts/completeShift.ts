import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import "dotenv/config";
import type { Shift } from "@shiftmarketplace/shared";
import { completeAssignedShiftCore } from "./completeShiftCore";

function mapCoreFailureToHttps(
  message: string,
  paymentIntentId: string | null,
): string {
  if (message === "invalid_status") {
    return "Shift can only be completed when status is accepted or in progress.";
  }
  if (message === "no_payment_intent") {
    return "Shift has no payment to capture.";
  }
  if (message === "no_worker") {
    return "Shift has no assigned worker.";
  }
  if (message.startsWith("payment_intent_")) {
    const st = message.replace("payment_intent_", "");
    const actionable =
      st === "requires_payment_method" ||
      st === "requires_confirmation" ||
      st === "requires_action" ?
        "Payment is not authorized yet. Please authorize payment for this shift first." :
        `PaymentIntent is currently ${st}.`;
    return `${actionable} PaymentIntent ${paymentIntentId ?? "unknown"}.`;
  }
  if (message.startsWith("capture_failed:")) {
    const rest = message.slice("capture_failed:".length);
    return `Payment capture failed: ${rest}. Check Stripe Dashboard for PaymentIntent ${paymentIntentId ?? "unknown"}.`;
  }
  return message;
}

export const completeShift = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { shiftId } = request.data ?? {};

  if (!shiftId || typeof shiftId !== "string") {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  const db = getFirestore();
  const shiftRef = db.collection("shifts").doc(shiftId);
  const shiftSnap = await shiftRef.get();

  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftSnap.data() as Shift;
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }

  const result = await completeAssignedShiftCore(shiftRef, shift);

  if (!result.ok) {
    if (result.message === "already_completed") {
      return {
        success: true,
        message: "Shift was already completed.",
        shiftId,
        payoutId: "",
      };
    }
    throw new HttpsError(
      "failed-precondition",
      mapCoreFailureToHttps(result.message, shift.paymentIntentId ?? null),
    );
  }

  return {
    success: true,
    message: result.message,
    shiftId,
    payoutId: result.payoutId,
  };
});
