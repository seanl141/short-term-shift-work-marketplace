const functions = require("firebase-functions");
const admin = require("firebase-admin");
const express = require("express");

const requireAuth = require("./auth/requireAuth");
const devController = require("./dev/dev.controller");

const userController = require("./users/users.controller");

admin.initializeApp();
const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.send({status: "ok"});
});

// DEV ROUTES
app.post("/dev/setRole", devController.setRole);
app.post("/dev/createUserProfile", devController.createUserProfile);
app.get("/me", requireAuth, userController.testAuth);


exports.api = functions.https.onRequest(app);
