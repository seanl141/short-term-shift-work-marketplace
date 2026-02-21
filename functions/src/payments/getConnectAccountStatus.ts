import { onCall, HttpsError } from "firebase-functions/v2/https";
import Stripe from "stripe";
import { getFirestore } from "firebase-admin/firestore";
import "dotenv/config";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

const db = getFirestore();

/**
 * Returns whether the current user's Connect account has completed onboarding.
 * Only when details_submitted is true can the account receive transfers.
 */
export const getConnectAccountStatus = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const uid = request.auth.uid;
  const userSnap = await db.collection("users").doc(uid).get();
  const userData = userSnap.exists ? userSnap.data() : {};
  const stripeAccountId = userData?.stripeAccountId as string | undefined;

  if (!stripeAccountId) {
    return { hasAccount: false, detailsSubmitted: false };
  }

  try {
    const account = await stripe.accounts.retrieve(stripeAccountId);
    const detailsSubmitted = account.details_submitted === true;
    return {
      hasAccount: true,
      detailsSubmitted,
      stripeAccountId,
    };
  } catch {
    return { hasAccount: false, detailsSubmitted: false };
  }
});
