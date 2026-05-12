/**
 * F-Droid / clean-room installs: `OYSTER_POSTINSTALL_MODE=fdroid npm ci` skips Android patch scripts
 * (see docs/FDROID_FOSS_ROADMAP.md Phase 2). Default runs the full Play-oriented patch chain.
 */
const { spawnSync } = require("child_process");
const path = require("path");

const mode = (process.env.OYSTER_POSTINSTALL_MODE ?? "full").trim().toLowerCase();
if (mode === "fdroid" || mode === "skip-android-patches") {
  console.log(
    `[postinstall] OYSTER_POSTINSTALL_MODE=${mode} — skipping Android patch scripts (see FDROID_FOSS_ROADMAP Phase 2).`,
  );
  process.exit(0);
}

const patches = [
  "patch-react-native-webview-android.cjs",
  "patch-async-storage-to-mmkv.cjs",
  "patch-expo-md5-android.cjs",
  "patch-expo-runtime-md5-jars.cjs",
  "patch-expo-crypto-android.cjs",
  "patch-expo-autolinking-md5-android.cjs",
  "patch-expo-filesystem-storage-android.cjs",
  "patch-expo-logging-android.cjs",
  "patch-react-native-logging-android.cjs",
  "patch-react-native-screens-android.cjs",
  "patch-expo-modules-core-android.cjs",
  "patch-react-native-ghost-findings-android.cjs",
  "patch-react-runtime-ghost-strings-jars.cjs",
  "patch-hardcoded-strings-android-jars.cjs",
  "patch-sha1-android-jars.cjs",
  "patch-external-storage-android-jars.cjs",
  "patch-react-native-android-edge-play.cjs",
];

const mobileRoot = path.join(__dirname, "..");
for (const name of patches) {
  const script = path.join(__dirname, name);
  const r = spawnSync(process.execPath, [script], { stdio: "inherit", cwd: mobileRoot });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}
