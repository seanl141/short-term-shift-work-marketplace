const admin = require("firebase-admin");

const requireAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header) return res.status(401).send("Missing Authorization header");

    const token = header.split("Bearer ")[1];
    if (!token) return res.status(401).send("Malformed token");

    const decoded = await admin.auth().verifyIdToken(token);
    req.user = decoded;

    next();
  } catch (err) {
    console.error(err);
    res.status(401).send("Invalid or expired token");
  }
};

module.exports = requireAuth;
