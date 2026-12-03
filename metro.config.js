const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// shortcut: native packages live at E:\p\* so ninja stays under 260 chars.
// Metro only indexes the app tree, so those files must resolve deps from here.
config.watchFolders = [path.resolve("E:/p")];
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, "node_modules"),
  ...(config.resolver.nodeModulesPaths ?? []),
];

module.exports = config;
