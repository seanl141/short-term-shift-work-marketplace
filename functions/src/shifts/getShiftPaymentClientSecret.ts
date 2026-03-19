import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";
import type { Shift } from "@shiftmarketplace/shared";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

export const getShiftPaymentClientSecret = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "User must be logged in.");
  }

  const businessId = request.auth.uid;
  const { shiftId } = request.data ?? {};

  if (!shiftId || typeof shiftId !== "string") {
    throw new HttpsError("invalid-argument", "Missing shiftId.");
  }

  const db = getFirestore();
  const shiftSnap = await db.collection("shifts").doc(shiftId).get();

  if (!shiftSnap.exists) {
    throw new HttpsError("not-found", "Shift not found.");
  }

  const shift = shiftSnap.data() as Shift;
  if (shift.businessId !== businessId) {
    throw new HttpsError("permission-denied", "You do not own this shift.");
  }

  const paymentIntentId = shift.paymentIntentId ?? null;
  if (!paymentIntentId) {
    throw new HttpsError(
      "failed-precondition",
      "This shift has no payment intent.",
    );
  }

  const pi = await stripe.paymentIntents.retrieve(paymentIntentId);

  return {
    paymentIntentId: pi.id,
    status: pi.status,
    clientSecret: pi.client_secret ?? null,
  };
});

