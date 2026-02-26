const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Prefer CommonJS for Firebase to avoid duplicated module instances.
config.resolver.mainFields = ["react-native", "main"];
// Avoid package "exports" resolving to ESM, which can create duplicate singletons.
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "react-native"];

// Stub native-only Stripe SDK on web so the app can build for web (payment flows require native).
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && moduleName === "@stripe/stripe-react-native") {
    return {
      type: "sourceFile",
      filePath: path.resolve(__dirname, "stripe-web-stub.js"),
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
