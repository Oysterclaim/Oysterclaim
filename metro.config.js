const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// Fix Supabase/React Native: Metro fails to resolve @supabase/auth-js and package exports.
// See https://github.com/supabase/supabase-js/issues/1258
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "default", "browser"];

// Play review / some OEM builds can ship without the AsyncStorage native module wired up correctly.
// If AsyncStorage is null at runtime, RN never registers "main" and the app black-screens.
// We route ALL imports (including subpaths) to a JS+MMKV shim. `extraNodeModules` alone is not
// reliable for release bundles on EAG — `resolveRequest` is.
const asyncStorageShim = path.resolve(__dirname, "src/shims/asyncStorage.ts");
const upstreamResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === "@react-native-async-storage/async-storage" ||
    moduleName.startsWith("@react-native-async-storage/async-storage/")
  ) {
    return { type: "sourceFile", filePath: asyncStorageShim };
  }
  if (upstreamResolveRequest) {
    return upstreamResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
