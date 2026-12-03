const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const {withNativeWind} = require('nativewind/metro');
const fs = require('node:fs');
const path = require('node:path');
const modulesPath = fs.realpathSync(path.join(__dirname, 'node_modules'));

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // Metro must see real package paths when node_modules is a Windows junction.
  watchFolders: [modulesPath],
  resolver: {
    useWatchman: false,
    nodeModulesPaths: [modulesPath],
  },
};

module.exports = withNativeWind(mergeConfig(getDefaultConfig(__dirname), config), {
  input: './global.css',
});
