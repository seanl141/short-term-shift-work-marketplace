module.exports = (role) => async (req, res, next) => {
  const token = req.headers.authorization?.split("Bearer ")[1];
  if (!token) return res.status(401).send("No token");

  const decoded = await admin.auth().verifyIdToken(token);
  if (decoded.role !== role) {
    return res.status(403).send("Forbidden");
  }

  req.user = decoded;
  next();
};