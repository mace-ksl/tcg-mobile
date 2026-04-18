const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Allow bundling binary model assets
config.resolver.assetExts.push('onnx', 'bin');
module.exports = config;
