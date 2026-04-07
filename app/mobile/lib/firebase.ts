import { Platform } from "react-native";
import { getApps, initializeApp, getApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import * as FirebaseAuth from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
};

const missingConfigKeys = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missingConfigKeys.length > 0) {
  throw new Error(
    `Missing Firebase config keys: ${missingConfigKeys.join(", ")}. ` +
      "Set EXPO_PUBLIC_FIREBASE_* variables in app/mobile/.env.",
  );
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let auth: Auth;
const getReactNativePersistence =
  (
    FirebaseAuth as typeof FirebaseAuth & {
      getReactNativePersistence?: (
        storage: unknown,
      ) => FirebaseAuth.Persistence;
    }
  ).getReactNativePersistence ?? null;
const asyncStorage = (() => {
  try {
    return require("@react-native-async-storage/async-storage").default;
  } catch {
    return null;
  }
})();

if (asyncStorage && getReactNativePersistence) {
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(asyncStorage),
    });
  } catch {
    auth = getAuth(app);
  }
} else {
  auth = getAuth(app);
}

const db = getFirestore(app);
const functions = getFunctions(app, "europe-west2");
const storage = getStorage(app);

const useEmulators = process.env.EXPO_PUBLIC_USE_EMULATORS === "true";
const emulatorHost =
  process.env.EXPO_PUBLIC_EMULATOR_HOST ??
  (Platform.OS === "android" ? "10.0.2.2" : "127.0.0.1");

console.log("USE_EMULATORS:", useEmulators);
console.log("EMULATOR_HOST:", emulatorHost);
console.log("PROJECT_ID:", firebaseConfig.projectId);
console.log("FUNCTIONS_REGION:", "europe-west2");

if (useEmulators) {
  const globalWithEmulators = globalThis as typeof globalThis & {
    __emulatorsConnected?: boolean;
  };

  if (!globalWithEmulators.__emulatorsConnected) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, emulatorHost, 8080);
    connectFunctionsEmulator(functions, emulatorHost, 5001);
    connectStorageEmulator(storage, emulatorHost, 9199);

    globalWithEmulators.__emulatorsConnected = true;
  }
}

export { app, auth, db, functions, storage };
