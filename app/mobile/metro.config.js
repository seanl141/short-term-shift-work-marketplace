const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedDist = path.resolve(projectRoot, "../../shared/dist");

const config = getDefaultConfig(projectRoot);

// Watch only built shared output
config.watchFolders = [sharedDist];

// Prefer CommonJS for Firebase to avoid duplicated module instances.
config.resolver.mainFields = ["react-native", "main"];
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "react-native"];

// Stub native-only Stripe SDK on web so the app can build for web.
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