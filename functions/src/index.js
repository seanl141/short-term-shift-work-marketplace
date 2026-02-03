require("dotenv").config();

const { getFirestore, FieldValue } = require("firebase-admin/firestore");

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("Missing STRIPE_SECRET_KEY in functions/.env");
}

const functions = require("firebase-functions");
const admin = require("firebase-admin");
const express = require("express");

const requireAuth = require("./auth/requireAuth");
const devController = require("./dev/dev.controller");

const userController = require("./users/users.controller");

const Stripe = require("stripe");
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

admin.initializeApp();
const app = express();

app.post("/webhooks/stripe", express.raw({ type: "application/json" }), async (req, res) => {
  console.log("HIT /webhooks/stripe", req.headers["stripe-signature"] ? "has_sig" : "no_sig");

  const sig = req.headers["stripe-signature"];
 
  if (!sig) return res.status(400).send("Missing stripe-signature");
  if (!process.env.STRIPE_WEBHOOK_SECRET) return res.status(500).send("Missing webhook secret");

  let event;
  try {
    const rawBody = req.rawBody ?? req.body; 
    event = stripe.webhooks.constructEvent(
      rawBody,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
    console.log("Stripe event type:", event.type);
  } catch (err) {
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).send("Bad signature");
  }

  try {
    if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.payment_failed") {
      const pi = event.data.object;

      await getFirestore().collection("payments").doc(pi.id).set(
        {
          status: pi.status,
          updatedAt: FieldValue.serverTimestamp(),
          metadata: pi.metadata || {},
        },
        { merge: true }
      );
    }

    return res.json({ received: true });
  } catch (e) {
    console.error("Webhook handler error:", e);
    return res.status(500).send("Webhook handler failed");
  }
});

app.use((req, res, next) => {
  if (req.originalUrl && req.originalUrl.includes("/webhooks/stripe")) {
    return next();
  }
  return express.json()(req, res, next);
});

app.get("/health", (req, res) => {
  res.send({status: "ok"});
});

app.post("/payments/create-intent", async (req, res) => {
  try {
    const { amountCents, shiftId } = req.body;

    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: "amountCents must be a positive integer" });
    }

    const pi = await stripe.paymentIntents.create({
      amount: amountCents,
      currency: "eur",
      automatic_payment_methods: { enabled: true },
      metadata: { shiftId: shiftId || "" },
    });

    await getFirestore().collection("payments").doc(pi.id).set({
      amountCents,
      shiftId: shiftId || null,
      status: pi.status,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return res.json({ clientSecret: pi.client_secret, paymentIntentId: pi.id });
  } catch (e) {
    console.error("create-intent error:", e);
    return res.status(500).json({ error: "internal_error" });
  }
});

// DEV ROUTES
app.post("/dev/setRole", devController.setRole);
app.post("/dev/createUserProfile", devController.createUserProfile);
app.get("/me", requireAuth, userController.testAuth);


exports.api = functions.https.onRequest(app);

