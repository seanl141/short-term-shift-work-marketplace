import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";
import type { ShiftApplication, Shift } from "@shiftmarketplace/shared";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

function amountCentsForShift(shift: Shift): number {
  const start = new Date(shift.startTime).getTime();
  const end = new Date(shift.endTime).getTime();
  const durationHours = (end - start) / (1000 * 60 * 60);
  const amountEur = durationHours * shift.hourlyRate;
  const cents = Math.round(amountEur * 100);
  return Math.max(100, cents); // minimum €1
}

export const acceptApplication = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { applicationId } = request.data ?? {};

  if (!applicationId || typeof applicationId !== "string") {
    throw new HttpsError("invalid-argument", "Missing applicationId.");
  }

  const db = getFirestore();
  const appSnap = await db.collection("shiftApplications").doc(applicationId).get();
  if (!appSnap.exists) {
    throw new HttpsError("not-found", "Application not found.");
  }
  const app = appSnap.data() as ShiftApplication;
  if (app.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }
  if (app.status !== "pending") {
    throw new HttpsError(
      "failed-precondition",
      "This application has already been reviewed.",
    );
  }

  const shiftSnap = await db.collection("shifts").doc(app.shiftId).get();
  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }
  const shift = shiftSnap.data() as Shift;
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }
  if (shift.status !== "posted") {
    throw new HttpsError(
      "failed-precondition",
      "Shift is no longer open for applications.",
    );
  }

  const startMs = new Date(shift.startTime).getTime();
  if (!Number.isFinite(startMs) || startMs < Date.now()) {
    throw new HttpsError(
      "failed-precondition",
      "Shift start time has passed; this listing can no longer be filled.",
    );
  }

  const shiftId = app.shiftId;
  const amountCents = amountCentsForShift(shift);

  const payoutsEnabled = (process.env.STRIPE_PAYOUTS_ENABLED ?? "").toLowerCase() === "true";
  let workerStripeAccountId: string | undefined;
  if (payoutsEnabled && app.workerId) {
    const workerDoc = await db.collection("users").doc(app.workerId).get();
    workerStripeAccountId = workerDoc.exists ?
      (workerDoc.data()?.stripeAccountId as string | undefined) :
      undefined;
  }

  const piParams: Stripe.PaymentIntentCreateParams = {
    amount: amountCents,
    currency: "eur",
    capture_method: "manual",
    automatic_payment_methods: { enabled: true },
    metadata: {
      shiftId,
      applicationId,
      businessId,
      workerId: app.workerId,
    },
  };
  if (workerStripeAccountId) {
    piParams.transfer_data = { destination: workerStripeAccountId };
  }
  const pi = await stripe.paymentIntents.create(piParams);

  return {
    success: true,
    message: "Payment created. Complete payment authorization to accept this worker.",
    shiftId,
    applicationId,
    clientSecret: pi.client_secret ?? null,
    paymentIntentId: pi.id,
    amountCents,
  };
});
