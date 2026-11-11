const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

// npm workspaces hoist dependencies to the repo root, so packages/app/node_modules does not exist.
// Serve from the workspace root; otherwise the dev server requests
// ./node_modules/expo-router/entry.bundle, gets a 404, and the web page stays blank.
process.env.EXPO_USE_METRO_WORKSPACE_ROOT = "1";

const config = getDefaultConfig(__dirname);

config.watchFolders = [
  path.resolve(__dirname, "../../"),
];

config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, "node_modules"),
  path.resolve(__dirname, "../../node_modules"),
];

config.resolver.disableHierarchicalLookup = true;

module.exports = config;
