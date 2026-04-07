import { onCall, HttpsError } from "firebase-functions/v2/https";
import Stripe from "stripe";
import "dotenv/config";

// Stripe client (server-side only)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

// Callable function: createPaymentIntent({ amount, currency })
export const createPaymentIntent = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const data = request.data as { amount?: number; currency?: string };
  const amount = Number(data.amount); // e.g. 500 = €5.00
  const currency = String(data.currency || "eur").toLowerCase();

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new HttpsError("invalid-argument", "amount must be a positive number (in cents)");
  }

  try {
    const pi = await stripe.paymentIntents.create({
      amount,
      currency,
      automatic_payment_methods: { enabled: true },
    });

    return { clientSecret: pi.client_secret, paymentIntentId: pi.id };
  } catch (e: any) {
    throw new HttpsError("internal", e.message ?? "Stripe error");
  }
});
