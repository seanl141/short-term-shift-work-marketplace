import { onRequest } from "firebase-functions/v2/https";
import { getAuthUrl } from "./oauth";

export const googleAuthStart = onRequest((req, res) => {
    const uid = req.query.uid as string;
    if (!uid) {
        res.status(400).send("Missing uid");
        return;
    }

    const url = getAuthUrl(uid);
    res.redirect(url);
});
