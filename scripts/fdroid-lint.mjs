#!/usr/bin/env node
/**
 * Run `fdroid lint` against fdroid/metadata using the in-repo lint harness config.
 * Requires: pip install fdroidserver
 */
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const harness = join(root, "fdroid", "lint-harness");
const metadataSrc = join(root, "fdroid", "metadata", "com.oysterclaim.app.fdroid.yml");
const metadataDir = join(harness, "metadata");
const metadataDest = join(metadataDir, "com.oysterclaim.app.yml");

mkdirSync(metadataDir, { recursive: true });
copyFileSync(metadataSrc, metadataDest);

const fdroid =
  process.platform === "win32"
    ? spawnSync("where", ["fdroid"], { encoding: "utf8" }).status === 0
      ? "fdroid"
      : null
    : "fdroid";

function findFdroidExe() {
  if (fdroid) return fdroid;
  const local = process.env.LOCALAPPDATA;
  if (local && process.platform === "win32") {
    const guess = join(
      local,
      "Packages",
      "PythonSoftwareFoundation.Python.3.11_qbz5n2kfra8p0",
      "LocalCache",
      "local-packages",
      "Python311",
      "Scripts",
      "fdroid.exe",
    );
    if (existsSync(guess)) return guess;
  }
  return null;
}

const exe = findFdroidExe();
if (!exe) {
  console.error("fdroid CLI not found. Install with: pip install fdroidserver");
  process.exit(1);
}

const result = spawnSync(exe, ["lint", "com.oysterclaim.app"], {
  cwd: harness,
  stdio: "inherit",
  env: { ...process.env, FDROID_DATA: harness },
});

process.exit(result.status ?? 1);
