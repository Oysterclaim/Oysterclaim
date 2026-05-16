const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.join(__dirname, "..");

const manifestPath = path.join(
  repoRoot,
  "node_modules",
  "expo-file-system",
  "android",
  "src",
  "main",
  "AndroidManifest.xml",
);

const pluginPath = path.join(
  repoRoot,
  "node_modules",
  "expo-file-system",
  "plugin",
  "src",
  "withFileSystem.ts",
);

const builtPluginPath = path.join(
  repoRoot,
  "node_modules",
  "expo-file-system",
  "plugin",
  "build",
  "withFileSystem.js",
);

function replaceOnce(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo file-system storage patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

function patchManifest(source) {
  return replaceOnce(
    source,
    `    <uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"/>\n    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />\n`,
    `    <uses-permission android:name="android.permission.INTERNET"/>\n`,
    "remove expo-file-system storage permissions from Android manifest",
  );
}

function patchPlugin(source) {
  return replaceOnce(
    source,
    `  return AndroidConfig.Permissions.withPermissions(config, [\n    'android.permission.READ_EXTERNAL_STORAGE',\n    'android.permission.WRITE_EXTERNAL_STORAGE',\n    'android.permission.INTERNET',\n  ]);\n`,
    `  return AndroidConfig.Permissions.withPermissions(config, [\n    'android.permission.INTERNET',\n  ]);\n`,
    "remove expo-file-system storage permissions from config plugin",
  );
}

function patchBuiltPlugin(source) {
  return replaceOnce(
    source,
    `    return config_plugins_1.AndroidConfig.Permissions.withPermissions(config, [\n        'android.permission.READ_EXTERNAL_STORAGE',\n        'android.permission.WRITE_EXTERNAL_STORAGE',\n        'android.permission.INTERNET',\n    ]);\n`,
    `    return config_plugins_1.AndroidConfig.Permissions.withPermissions(config, [\n        'android.permission.INTERNET',\n    ]);\n`,
    "remove expo-file-system storage permissions from built config plugin",
  );
}

const targets = [
  { filePath: manifestPath, patch: patchManifest },
  { filePath: pluginPath, patch: patchPlugin },
  { filePath: builtPluginPath, patch: patchBuiltPlugin },
];

let anyChanged = false;

for (const target of targets) {
  if (!fs.existsSync(target.filePath)) {
    console.log(
      "Expo file-system storage patch target not found, skipping:",
      path.relative(repoRoot, target.filePath),
    );
    continue;
  }

  const original = fs.readFileSync(target.filePath, "utf8");
  const result = target.patch(original);

  if (result.changed) {
    fs.writeFileSync(target.filePath, result.source, "utf8");
    anyChanged = true;
  }
}

if (anyChanged) {
  console.log("Expo file-system storage patches applied");
} else {
  console.log("Expo file-system storage patches already applied");
}
