import { onRequest } from "firebase-functions/v2/https";
import { exchangeCodeForTokens } from "./oauth";
import { getFirestore } from "firebase-admin/firestore";

export const googleOAuthCallback = onRequest(async (req, res) => {
  try {
    const code = req.query.code as string;
    const uid = req.query.state as string;

    if (!code) {
      res.status(400).send("Missing code");
      return;
    }

    if (!uid) {
      res.status(400).send("Missing state (uid)");
      return;
    }

    const tokens = await exchangeCodeForTokens(code);

    if (!tokens.refresh_token) {
      res.status(400).send("Failed to retrieve refresh token");
      return;
    }

    // // For now: temporarily hardcode user ID
    // const userId = "test-user";

    const db = getFirestore();

    await db.collection("users").doc(uid).set(
      {
        googleCalendar: {
          refreshToken: tokens.refresh_token,
          connected: true,
          connectedAt: new Date().toISOString(),
        },
      },
      { merge: true },
    );

    console.log("Google Calendar connected for user", uid);

    res.send("Google Calendar connected successfully!");
  } catch (error) {
    console.error(error);
    res.status(500).send("OAuth failed");
  }
});
