const fs = require("node:fs");
const path = require("node:path");

const expoGradleExtensionPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo-modules-autolinking",
  "android",
  "expo-gradle-plugin",
  "expo-autolinking-plugin-shared",
  "src",
  "main",
  "kotlin",
  "expo",
  "modules",
  "plugin",
  "ExpoGradleExtension.kt",
);

function replaceOnce(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo autolinking MD5 patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

if (!fs.existsSync(expoGradleExtensionPath)) {
  console.log(
    "Expo autolinking MD5 patch target not found, skipping:",
    path.relative(path.join(__dirname, ".."), expoGradleExtensionPath),
  );
  process.exit(0);
}

const original = fs.readFileSync(expoGradleExtensionPath, "utf8");
let next = original;
let changed = false;

const commentResult = replaceOnce(
  next,
  `   * MD5 hash of the configuration.\n`,
  `   * SHA-256 hash of the configuration.\n`,
  "update autolinking hash comment",
);
next = commentResult.source;
changed = changed || commentResult.changed;

const digestResult = replaceOnce(
  next,
  `      val md = MessageDigest.getInstance("MD5")`,
  `      val md = MessageDigest.getInstance("SHA-256")`,
  "swap autolinking digest algorithm",
);
next = digestResult.source;
changed = changed || digestResult.changed;

if (changed) {
  fs.writeFileSync(expoGradleExtensionPath, next, "utf8");
  console.log("Expo autolinking MD5 patch applied");
} else {
  console.log("Expo autolinking MD5 patch already applied");
}
