import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";
import "dotenv/config";

const db = getFirestore();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-02-25.clover",
});

type PayoutDoc = {
  workerUid: string;
  employerUid: string;
  amount: number;
  currency: string;
  status: "pending" | "paid";
  stripeTransferId?: string | null;
  mode?: "mock" | "stripe";
  createdAt: string;
  updatedAt?: string;
};

export const issuePayoutToWorker = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const { payoutId } = request.data ?? {};
  if (!payoutId) {
    throw new HttpsError("invalid-argument", "Missing payoutId");
  }

  const payoutRef = db.collection("payouts").doc(String(payoutId));
  const payoutSnap = await payoutRef.get();

  if (!payoutSnap.exists) {
    throw new HttpsError("not-found", "Payout not found");
  }

  const payout = payoutSnap.data() as PayoutDoc;

  if (payout.status === "paid") {
    return {
      payoutId: String(payoutId),
      status: "paid",
      mode: payout.mode ?? "mock",
      stripeTransferId: payout.stripeTransferId ?? null,
      message: "Payout already paid",
    };
  }

  const payoutsEnabled = (process.env.STRIPE_PAYOUTS_ENABLED ?? "").toLowerCase() === "true";

  // Default: mock mode for stable demos
  if (!payoutsEnabled) {
    await payoutRef.set(
      {
        status: "paid",
        mode: "mock",
        stripeTransferId: null,
        paidAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    return {
      payoutId: String(payoutId),
      status: "paid",
      mode: "mock",
      stripeTransferId: null,
    };
  }

  // Stripe mode (future use): requires worker to have a connected account id
  const workerRef = db.collection("users").doc(String(payout.workerUid));
  const workerSnap = await workerRef.get();
  const workerData = workerSnap.exists ? workerSnap.data() : null;
  const stripeAccountId = workerData?.stripeAccountId as string | undefined;

  if (!stripeAccountId) {
    throw new HttpsError("failed-precondition", "Worker has no connected Stripe account");
  }

  // Transfers require Stripe Connect and available balance in the platform account.
  // This may fail in test mode depending on your Stripe account configuration.
  const transfer = await stripe.transfers.create({
    amount: payout.amount,
    currency: payout.currency,
    destination: stripeAccountId,
    metadata: { payoutId: String(payoutId), workerUid: String(payout.workerUid) },
  });

  await payoutRef.set(
    {
      status: "paid",
      mode: "stripe",
      stripeTransferId: transfer.id,
      paidAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );

  return {
    payoutId: String(payoutId),
    status: "paid",
    mode: "stripe",
    stripeTransferId: transfer.id,
  };
});
