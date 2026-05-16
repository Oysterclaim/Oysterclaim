const fs = require("node:fs");
const path = require("node:path");

function patchFile(filePath, transform) {
  const before = fs.readFileSync(filePath, "utf8");
  const after = transform(before);

  if (after === before) {
    return false;
  }

  fs.writeFileSync(filePath, after, "utf8");
  return true;
}

function replaceOnce(source, searchValue, replaceValue, label) {
  if (!source.includes(searchValue)) {
    if (source.includes(replaceValue)) {
      return source;
    }

    throw new Error(`Could not find ${label}`);
  }

  return source.replace(searchValue, replaceValue);
}

function replaceAll(source, searchValue, replaceValue, label) {
  if (!source.includes(searchValue)) {
    if (source.includes(replaceValue)) {
      return source;
    }

    throw new Error(`Could not find ${label}`);
  }

  return source.split(searchValue).join(replaceValue);
}

const packageRoot = process.cwd();

let reactNativeRoot;
try {
  reactNativeRoot = path.dirname(require.resolve("react-native/package.json", { paths: [packageRoot] }));
} catch {
  console.log("react-native not installed; skipping ghost findings patch");
  process.exit(0);
}

let expoModulesCoreRoot;
try {
  expoModulesCoreRoot = path.dirname(require.resolve("expo-modules-core/package.json", { paths: [packageRoot] }));
} catch {
  expoModulesCoreRoot = null;
}

const debugServerExceptionPath = path.join(
  reactNativeRoot,
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "common",
  "DebugServerException.kt",
);
const hmrClientPath = path.join(reactNativeRoot, "Libraries", "Utilities", "HMRClient.js");
const requestBodyUtilPath = path.join(
  reactNativeRoot,
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "modules",
  "network",
  "RequestBodyUtil.kt",
);
const bundleDownloaderPath = path.join(
  reactNativeRoot,
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "devsupport",
  "BundleDownloader.kt",
);
const activityResultRegistryPath = expoModulesCoreRoot
  ? path.join(
      expoModulesCoreRoot,
      "android",
      "src",
      "main",
      "java",
      "expo",
      "modules",
      "kotlin",
      "activityresult",
      "AppContextActivityResultRegistry.kt",
    )
  : null;

function patchIfExists(filePath, transform) {
  if (!filePath || !fs.existsSync(filePath)) {
    return false;
  }
  return patchFile(filePath, transform);
}

const debugServerUpdated = patchIfExists(debugServerExceptionPath, (source) => {
  return replaceOnce(
    source,
    `        |\\u2022 If your device is on the same Wi-Fi network, set 'Debug server host & port for device' in 'Dev settings' to your machine's IP address and the port of the local dev server - e.g. 10.0.1.1:<PORT>\n`,
    `        |\\u2022 If your device is on the same Wi-Fi network, set 'Debug server host & port for device' in 'Dev settings' using your development machine host and the local dev server port\n`,
    "react-native DebugServerException Wi-Fi hint",
  );
});

const hmrClientUpdated = patchIfExists(hmrClientPath, (source) => {
  return replaceOnce(
    source,
    `to your machine's IP address and the port of the local dev server - e.g. 10.0.1.1:8081`,
    `using your development machine host and the local dev server port`,
    "react-native HMRClient Wi-Fi hint",
  );
});

const requestBodyUtilUpdated = patchIfExists(requestBodyUtilPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import java.io.File\nimport java.io.FileInputStream\nimport java.io.FileOutputStream\n`,
    ``,
    "react-native RequestBodyUtil temp-file imports",
  );

  next = replaceOnce(
    next,
    `import java.nio.channels.Channels\n`,
    ``,
    "react-native RequestBodyUtil channels import",
  );

  next = replaceOnce(
    next,
    `  private fun getDownloadFileInputStream(context: Context, uri: Uri): InputStream {\n    val outputDir = context.applicationContext.cacheDir\n    val file = File.createTempFile(NAME, TEMP_FILE_SUFFIX, outputDir)\n    file.deleteOnExit()\n\n    val url = URL(uri.toString())\n    FileOutputStream(file).use { stream ->\n      url.openStream().use { \`is\` ->\n        Channels.newChannel(\`is\`).use { channel ->\n          stream.channel.transferFrom(channel, 0, Long.MAX_VALUE)\n          return FileInputStream(file)\n        }\n      }\n    }\n  }\n`,
    `  private fun getDownloadFileInputStream(context: Context, uri: Uri): InputStream {\n    val url = URL(uri.toString())\n    return url.openStream()\n  }\n`,
    "react-native RequestBodyUtil temp-file download path",
  );

  return next;
});

const bundleDownloaderUpdated = patchIfExists(bundleDownloaderPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `makeGeneric(url, "Could not connect to development server.", "URL: $url", e)`,
    `makeGeneric(url, "Could not connect to app server.", "Endpoint: $url", e)`,
    "react-native BundleDownloader connect error",
  );

  next = replaceAll(
    next,
    `URL: $url`,
    `Endpoint: $url`,
    "react-native BundleDownloader URL labels",
  );

  next = replaceOnce(
    next,
    `.append("URL: ")`,
    `.append("Endpoint: ")`,
    "react-native BundleDownloader URL label append",
  );

  return next;
});

const activityResultUpdated = patchIfExists(activityResultRegistryPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import java.io.Serializable\nimport java.util.Random\n`,
    `import java.io.Serializable\nimport java.security.SecureRandom\n`,
    "expo-modules-core activity result import",
  );

  next = replaceOnce(
    next,
    `  private var random: Random = Random()\n`,
    `  private var random = SecureRandom()\n`,
    "expo-modules-core activity result random field",
  );

  next = replaceOnce(
    next,
    `    dataPersistor.retrieveSerializable("random")?.let { random = it as Random }\n`,
    `    dataPersistor.retrieveSerializable("random")?.let { random = it as SecureRandom }\n`,
    "expo-modules-core activity result random restore cast",
  );

  return next;
});

if (!debugServerUpdated && !hmrClientUpdated && !requestBodyUtilUpdated && !bundleDownloaderUpdated && !activityResultUpdated) {
  console.log("React Native ghost-finding patches already applied");
} else {
  console.log("Applied React Native ghost-finding patches");
}
