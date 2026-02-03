const admin = require("firebase-admin");

const setRole = async (req, res) => {
  const {uid, role} = req.body;

  if (!uid || !role) {
    return res.status(400).send("uid and role required");
  }

  await admin.auth().setCustomUserClaims(uid, {role});
  res.send({success: true});
};

const createUserProfile = async (req, res) => {
  const {uid, role, name} = req.body;

  await admin.firestore().collection("users").doc(uid).set({
    role,
    name,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  res.send({success: true});
};

module.exports = {
  setRole,
  createUserProfile,
};
