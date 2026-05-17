#!/usr/bin/env node
/**
 * Pre-submission checks for F-Droid (run before opening fdroiddata MR).
 * Does not submit anything; validates repo state locally.
 */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const VERSION_FILES = [
  {
    path: "apps/mobile/app.config.js",
    checks: [
      { re: /version:\s*"([^"]+)"/, label: "expo.version" },
      { re: /versionCode:\s*(\d+)/, label: "android.versionCode" },
      { re: /runtimeVersion:\s*"([^"]+)"/, label: "runtimeVersion" },
    ],
  },
  {
    path: "apps/mobile/android/app/build.gradle",
    checks: [
      { re: /versionCode\s+(\d+)/, label: "versionCode" },
      { re: /versionName\s+"([^"]+)"/, label: "versionName" },
    ],
  },
  {
    path: "fdroid/metadata/com.oysterclaim.app.fdroid.yml",
    checks: [
      { re: /versionName:\s*([^\s#]+)/, label: "versionName" },
      { re: /versionCode:\s*(\d+)/, label: "versionCode" },
      { re: /commit:\s*(v[\d.]+)/, label: "commit tag" },
    ],
  },
];

function fail(msg) {
  console.error(`\n✗ ${msg}`);
  process.exitCode = 1;
}

function ok(msg) {
  console.log(`✓ ${msg}`);
}

const versions = new Set();
const versionCodes = new Set();
let expectedTag = null;

for (const spec of VERSION_FILES) {
  const full = join(root, spec.path);
  if (!existsSync(full)) {
    fail(`Missing ${spec.path}`);
    continue;
  }
  const text = readFileSync(full, "utf8");
  for (const { re, label } of spec.checks) {
    const m = text.match(re);
    if (!m) {
      fail(`${spec.path}: could not find ${label}`);
      continue;
    }
    const value = m[1];
    if (label.includes("versionCode")) {
      versionCodes.add(value);
    } else if (label === "commit tag") {
      expectedTag = value;
    } else if (label.includes("version") || label === "runtimeVersion") {
      versions.add(value);
    }
    ok(`${spec.path} ${label} = ${value}`);
  }
}

if (versions.size > 1) {
  fail(`version strings disagree: ${[...versions].join(", ")}`);
} else if (versions.size === 1) {
  const v = [...versions][0];
  const tag = `v${v}`;
  if (expectedTag && expectedTag !== tag) {
    fail(`metadata commit ${expectedTag} does not match version tag ${tag}`);
  } else {
    ok(`version tag line should be: ${tag}`);
  }
}

if (versionCodes.size > 1) {
  fail(`versionCode values disagree: ${[...versionCodes].join(", ")}`);
}

const gradle = readFileSync(join(root, "apps/mobile/android/app/build.gradle"), "utf8");
if (!gradle.includes("productFlavors")) {
  fail("apps/mobile/android/app/build.gradle missing productFlavors (run scripts/restore-android-build-gradle.py)");
} else {
  ok("Gradle play/fdroid productFlavors present");
}

if (!existsSync(join(root, "apps/mobile/android/app/src/fdroid/AndroidManifest.xml"))) {
  fail("Missing apps/mobile/android/app/src/fdroid/AndroidManifest.xml");
} else {
  ok("fdroid flavor AndroidManifest present");
}

if (!existsSync(join(root, "apps/mobile/android/gradlew"))) {
  fail("Missing apps/mobile/android/gradlew — native tree must be committed");
} else {
  ok("Gradle wrapper committed");
}

if (!existsSync(join(root, "FUNDING.yml"))) {
  fail("Missing FUNDING.yml (donation URL verification for reviewers)");
} else {
  ok("FUNDING.yml present");
}

console.log("\nRunning fdroid:lint…");
const lint = spawnSync("npm", ["run", "fdroid:lint"], { cwd: root, stdio: "inherit", shell: true });
if (lint.status !== 0) {
  fail("fdroid:lint failed");
}

if (process.exitCode) {
  console.error("\nPreflight failed. Fix issues above before tagging or opening fdroiddata MR.");
} else {
  console.log("\nPreflight passed. Next: tag v{version}, push, confirm CI green, then fdroid/SUBMISSION_READY.md.");
}
