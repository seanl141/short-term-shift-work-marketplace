import { onCall, HttpsError } from "firebase-functions/v2/https";
import Stripe from "stripe";
import { getFirestore } from "firebase-admin/firestore";
import "dotenv/config";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-01-28.clover",
});

const db = getFirestore();

export const createConnectOnboardingLink = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const uid = request.auth.uid;

  const userRef = db.collection("users").doc(uid);
  const userSnap = await userRef.get();
  const userData = userSnap.exists ? userSnap.data() : {};
  let stripeAccountId = userData?.stripeAccountId as string | undefined;

  if (!stripeAccountId) {
    const account = await stripe.accounts.create({
      type: "express",
      business_type: "individual",
      country: "IE",
      capabilities: {
        transfers: { requested: true },
      },
      metadata: { uid },
    });

    stripeAccountId = account.id;
    await userRef.set({ stripeAccountId }, { merge: true });
  }

  const returnUrl =
    process.env.CONNECT_RETURN_URL ?? "https://your-domain.com/connect-return";
  const refreshUrl =
    process.env.CONNECT_REFRESH_URL ??
    "https://your-domain.com/connect-refresh";

  const accountLink = await stripe.accountLinks.create({
    account: stripeAccountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: "account_onboarding",
  });

  return { url: accountLink.url, stripeAccountId };
});
