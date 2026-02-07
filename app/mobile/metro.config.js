const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Prefer CommonJS for Firebase to avoid duplicated module instances.
config.resolver.mainFields = ["react-native", "main"];
// Avoid package "exports" resolving to ESM, which can create duplicate singletons.
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "react-native"];

module.exports = config;
