/**
 * Prefix for local fdroid Android builds so autolinking skips expo-updates (react-native.config.js).
 * Usage: node scripts/run-with-fdroid-channel.cjs npx expo run:android --variant fdroidDebug
 */
const { spawnSync } = require("node:child_process");

process.env.EXPO_PUBLIC_BUILD_CHANNEL = "fdroid";
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("run-with-fdroid-channel: missing command");
  process.exit(1);
}
const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
process.exit(r.status ?? 1);
