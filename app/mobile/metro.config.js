const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
<<<<<<< HEAD
/** Repo root: app/mobile → ../.. */
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Monorepo: shared lives under repo root; Metro must watch it for reloads.
config.watchFolders = [workspaceRoot];

// Built entry only — avoids Metro mis-resolving the package to package.json as JS
// (which caused: Unexpected token … "{"name"…" is not valid JSON).
const sharedMain = path.resolve(workspaceRoot, "shared", "dist", "index.js");
=======
const sharedDist = path.resolve(projectRoot, "../../shared/dist");

const config = getDefaultConfig(projectRoot);

// Watch only built shared output
config.watchFolders = [sharedDist];
>>>>>>> feature/read-cv

// Prefer CommonJS for Firebase to avoid duplicated module instances.
config.resolver.mainFields = ["react-native", "main"];
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "react-native"];

// Stub native-only Stripe SDK on web so the app can build for web.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "@shiftmarketplace/shared") {
    return { type: "sourceFile", filePath: sharedMain };
  }
  if (platform === "web" && moduleName === "@stripe/stripe-react-native") {
    return {
      type: "sourceFile",
      filePath: path.resolve(__dirname, "stripe-web-stub.js"),
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;