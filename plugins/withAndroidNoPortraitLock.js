const { withAndroidManifest, AndroidConfig } = require("@expo/config-plugins");

/**
 * Play Console / Android 16: apps must not lock MainActivity to portrait on large screens.
 * Expo's Orientation plugin sets `unspecified` for orientation "default", but manifest merger
 * can still pull `PORTRAIT` from an AAR. We force a non-locking value and tools:replace so the
 * app manifest wins over libraries.
 *
 * Must run after Expo's built-in AndroidConfig.Orientation.withOrientation (keep this plugin
 * last in app.config.js `plugins`).
 */
const SCREEN_ORIENTATION = AndroidConfig.Orientation.SCREEN_ORIENTATION_ATTRIBUTE;

function normalizeActivities(application) {
  const acts = application?.activity;
  if (!acts) return [];
  return Array.isArray(acts) ? acts : [acts];
}

function isMainActivity(activity) {
  const name = activity?.$?.["android:name"];
  if (!name) return false;
  const n = String(name);
  return n === ".MainActivity" || n.endsWith(".MainActivity");
}

function mergeToolsReplace(activity, attr) {
  activity.$ = activity.$ || {};
  const existing = activity.$["tools:replace"];
  const parts = existing
    ? String(existing)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  if (!parts.includes(attr)) parts.push(attr);
  activity.$["tools:replace"] = parts.join(",");
}

module.exports = function withAndroidNoPortraitLock(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults;
    AndroidConfig.Manifest.ensureToolsAvailable(manifest);

    const application = manifest.manifest?.application?.[0];
    if (!application) return mod;

    for (const activity of normalizeActivities(application)) {
      if (!isMainActivity(activity)) continue;
      activity.$ = activity.$ || {};
      mergeToolsReplace(activity, SCREEN_ORIENTATION);
      // Not portrait-locked; supports rotation on tablets / foldables (Android 16 guidance).
      activity.$[SCREEN_ORIENTATION] = "fullSensor";
    }

    return mod;
  });
};
