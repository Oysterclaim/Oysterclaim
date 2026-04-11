const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Fix Supabase/React Native: Metro fails to resolve @supabase/auth-js and package exports.
// See https://github.com/supabase/supabase-js/issues/1258
config.resolver.unstable_enablePackageExports = false;
config.resolver.unstable_conditionNames = ["require", "default", "browser"];

module.exports = config;
