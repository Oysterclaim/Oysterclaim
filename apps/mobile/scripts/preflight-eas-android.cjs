#!/usr/bin/env node
/**
 * Run before `eas build -p android` to catch config errors in seconds (not after a 4h queue).
 * Usage (repo root): npm run preflight:android -w oysterclaim-mobile
 */
const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");

const mobileRoot = path.join(__dirname, "..");
const repoRoot = path.join(mobileRoot, "..", "..");
let failed = 0;

function fail(msg) {
  console.error(`\n[preflight] FAIL: ${msg}`);
  failed += 1;
}

function ok(msg) {
  console.log(`[preflight] OK: ${msg}`);
}

// 1) Monorepo entry shim (Gradle resolveAppEntry on EAS uses apps/mobile when that tree is the app root)
const entryShim = path.join(mobileRoot, "index.ts");
if (!fs.existsSync(entryShim)) {
  fail(`missing ${path.relative(repoRoot, entryShim)} — Gradle/EAS can fail with "Cannot convert '' to File"`);
} else {
  ok("apps/mobile/index.ts exists");
}

// 2) Play production must bundle the play flavor (committed android/ uses productFlavors)
const easPath = path.join(mobileRoot, "eas.json");
if (fs.existsSync(easPath)) {
  const easRaw = fs.readFileSync(easPath, "utf8");
  if (!/bundlePlayRelease/.test(easRaw)) {
    fail("apps/mobile/eas.json production profile must use :app:bundlePlayRelease");
  } else {
    ok("eas.json production uses bundlePlayRelease");
  }
  if (!/CLAIMLY_USE_ASYNC_STORAGE_SHIM/.test(easRaw)) {
    fail(
      "apps/mobile/eas.json must set CLAIMLY_USE_ASYNC_STORAGE_SHIM=1 — release builds disable native AsyncStorage autolinking",
    );
  } else {
    ok("eas.json sets CLAIMLY_USE_ASYNC_STORAGE_SHIM for EAS bundles");
  }
}

// 3) Startup crash guard — Play build 84 crashed on missing ExpoCrypto native module
const rootIndex = path.join(repoRoot, "index.ts");
if (fs.existsSync(rootIndex)) {
  const indexSrc = fs.readFileSync(rootIndex, "utf8");
  if (/expo-standard-web-crypto|polyfillWebCrypto/.test(indexSrc)) {
    fail(
      "index.ts still imports expo-standard-web-crypto — causes instant crash on Play (ExpoCrypto native module missing). Use react-native-get-random-values instead.",
    );
  } else if (!/react-native-get-random-values/.test(indexSrc)) {
    fail("index.ts must import react-native-get-random-values before registerRootComponent");
  } else {
    ok("index.ts avoids ExpoCrypto startup crash");
  }
  const cryptoUuid = path.join(repoRoot, "src", "lib", "cryptoUuid.ts");
  if (!fs.existsSync(cryptoUuid)) {
    fail("missing src/lib/cryptoUuid.ts (randomUUID without expo-crypto native module)");
  } else {
    ok("src/lib/cryptoUuid.ts present");
  }
}

// 4) resolveAppEntry (same check Gradle runs at configure time)
try {
  const out = execSync(
    `node -e "require('expo/scripts/resolveAppEntry')" "${mobileRoot.replace(/\\/g, "/")}" android absolute`,
    { cwd: mobileRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
  if (!out || !fs.existsSync(out)) {
    fail(`resolveAppEntry returned invalid path: ${JSON.stringify(out)}`);
  } else {
    ok(`resolveAppEntry → ${path.relative(repoRoot, out)}`);
  }
} catch (e) {
  fail(`resolveAppEntry threw — ${e.stderr?.toString() || e.message}`);
}

// 5) Root app entry exists
if (!fs.existsSync(rootIndex)) {
  fail(`missing ${path.relative(repoRoot, rootIndex)}`);
} else {
  ok("repo root index.ts exists");
}

console.log("");
if (failed > 0) {
  console.error(`[preflight] ${failed} check(s) failed — fix before eas build.\n`);
  process.exit(1);
}
console.log("[preflight] All checks passed. Safe to queue: eas build -p android --profile production\n");
