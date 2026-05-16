/**
 * F-Droid / clean-room installs: `OYSTER_POSTINSTALL_MODE=fdroid npm ci` skips Android patch scripts
 * (see docs/FDROID_FOSS_ROADMAP.md Phase 2). Default runs the full Play-oriented patch chain.
 *
 * EAS "Install dependencies" often runs on an image where `javac` is not on PATH. Jar-repack patches
 * are skipped then (with a warning). Run `npm install` locally once with a JDK installed to apply
 * them to node_modules. To require JAR patches on CI, install a JDK on the builder image.
 */
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const mode = (process.env.OYSTER_POSTINSTALL_MODE ?? "full").trim().toLowerCase();
if (mode === "fdroid" || mode === "skip-android-patches") {
  console.log(
    `[postinstall] OYSTER_POSTINSTALL_MODE=${mode} — skipping Android patch scripts (see FDROID_FOSS_ROADMAP Phase 2).`,
  );
  process.exit(0);
}

/** Set in eas.json on EAS so cloud `npm install` never fails on patch scripts (JDK/Gradle layout differs from local). */
if ((process.env.EAS_SKIP_ANDROID_POSTINSTALL ?? "").trim() === "1") {
  console.log(
    "[postinstall] EAS_SKIP_ANDROID_POSTINSTALL=1 — skipping Android patch scripts on this machine (use local `npm install` + JDK for full patches).",
  );
  process.exit(0);
}

function hasJavacOnPath() {
  const r = spawnSync(process.platform === "win32" ? "javac.exe" : "javac", ["-version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return r.status === 0;
}

/** Patches that compile small Java helpers and/or repack JARs (need JDK `javac` + `jar` on PATH). */
const jdkOnlyPatches = new Set([
  "patch-expo-runtime-md5-jars.cjs",
  "patch-react-runtime-ghost-strings-jars.cjs",
  "patch-hardcoded-strings-android-jars.cjs",
  "patch-sha1-android-jars.cjs",
  "patch-external-storage-android-jars.cjs",
]);

const canRunJarPatches = hasJavacOnPath();

if (!canRunJarPatches && (process.env.CI === "true" || process.env.EAS_BUILD === "true")) {
  console.warn(
    "[postinstall] javac not on PATH (common on EAS install phase). Skipping JDK-only JAR patches; file-based patches still run.",
  );
  console.warn(
    "[postinstall] For full JAR hardening, run `npm install` locally with a JDK installed so those patches modify node_modules before you commit.",
  );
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
/** Monorepo root — Android patch scripts live in `<root>/scripts/android/`, not under `apps/mobile/scripts/`. */
const repoRoot = path.join(mobileRoot, "..", "..");
const sharedPatchDir = path.join(repoRoot, "scripts", "android");

for (const name of patches) {
  if (jdkOnlyPatches.has(name) && !canRunJarPatches) {
    console.log(`[postinstall] skip (no JDK on PATH): ${name}`);
    continue;
  }
  const script = path.join(sharedPatchDir, name);
  if (!fs.existsSync(script)) {
    console.error(
      `[postinstall] Missing patch script: ${script}\n` +
        "Expected monorepo layout: repo/scripts/android/*.cjs (run npm install from the workspace root).",
    );
    process.exit(1);
  }
  const r = spawnSync(process.execPath, [script], { stdio: "inherit", cwd: mobileRoot });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}
