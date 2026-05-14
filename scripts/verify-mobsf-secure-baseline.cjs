const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

function pass(message) {
  console.log(`PASS: ${message}`);
}

function expectIncludes(source, text, label) {
  if (!source.includes(text)) {
    fail(label);
    return false;
  }

  pass(label);
  return true;
}

function expectNotIncludes(source, text, label) {
  if (source.includes(text)) {
    fail(label);
    return false;
  }

  pass(label);
  return true;
}

const packageJson = JSON.parse(readText("package.json"));
const manifest = readText("android/app/src/main/AndroidManifest.xml");
const networkSecurityConfig = readText("android/app/src/main/res/xml/network_security_config.xml");
const runtimeHardening = readText("android/app/src/main/java/com/anonymous/claimlynative/RuntimeHardening.kt");
const mainApplication = readText("android/app/src/main/java/com/anonymous/claimlynative/MainApplication.kt");

const dependencyNames = new Set([
  ...Object.keys(packageJson.dependencies || {}),
  ...Object.keys(packageJson.devDependencies || {}),
]);

const trackerPackages = [
  "posthog-react-native",
  "posthog-js",
  "firebase",
  "@react-native-firebase/analytics",
  "@react-native-firebase/app",
  "mixpanel-react-native",
  "amplitude-js",
  "@amplitude/analytics-react-native",
  "expo-firebase-analytics",
];

for (const trackerPackage of trackerPackages) {
  if (dependencyNames.has(trackerPackage)) {
    fail(`Tracker dependency should not be present: ${trackerPackage}`);
  }
}

if (process.exitCode !== 1) {
  pass("No known tracker dependencies are present in package.json");
}

expectIncludes(
  manifest,
  'android:usesCleartextTraffic="false"',
  "AndroidManifest disables cleartext traffic",
);
expectIncludes(
  manifest,
  'android:networkSecurityConfig="@xml/network_security_config"',
  "AndroidManifest points to network_security_config",
);
expectIncludes(
  manifest,
  'android:allowBackup="false"',
  "AndroidManifest disables backup",
);
expectIncludes(
  manifest,
  'android:fullBackupContent="false"',
  "AndroidManifest disables full backup content",
);

expectIncludes(
  networkSecurityConfig,
  '<base-config cleartextTrafficPermitted="false" />',
  "Network security base config disables cleartext",
);
expectNotIncludes(
  networkSecurityConfig,
  "<certificates src=\"system\"",
  "Network security config does not trust system cert anchors explicitly",
);
expectIncludes(
  networkSecurityConfig,
  "nfgefnekyebjinpohqqt.supabase.co",
  "Network security config contains Supabase domain config",
);
expectIncludes(
  networkSecurityConfig,
  "tryclaimly.app",
  "Network security config contains tryclaimly.app domain config",
);
expectIncludes(
  networkSecurityConfig,
  "oysterclaim.com",
  "Network security config contains oysterclaim.com domain config",
);

expectIncludes(
  runtimeHardening,
  "Debug.isDebuggerConnected() || Debug.waitingForDebugger()",
  "Runtime hardening checks debugger attachment",
);
expectIncludes(
  runtimeHardening,
  'File("/proc/self/status")',
  "Runtime hardening checks tracer state",
);
expectIncludes(
  mainApplication,
  "RuntimeHardening.blockIfCompromised(this)",
  "MainApplication invokes runtime hardening on startup",
);

if (process.exitCode === 1) {
  process.exit(1);
}

console.log("Secure baseline checks passed");
