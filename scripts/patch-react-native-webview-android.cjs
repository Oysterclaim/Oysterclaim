const fs = require("node:fs");
const path = require("node:path");

const packageRoot = path.join(__dirname, "..", "node_modules", "react-native-webview", "android", "src", "main", "java", "com", "reactnativecommunity", "webview");
const managerPath = path.join(packageRoot, "RNCWebViewManagerImpl.kt");
const modulePath = path.join(packageRoot, "RNCWebViewModuleImpl.java");
const fileProviderPathsPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "react-native-webview",
  "android",
  "src",
  "main",
  "res",
  "xml",
  "file_provider_paths.xml",
);

function replaceOnce(source, before, after, label) {
  if (source.includes(after)) {
    return { source, changed: false, alreadyPatched: true };
  }

  if (!source.includes(before)) {
    throw new Error(`react-native-webview Android patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
    alreadyPatched: false,
  };
}

function patchManagerSource(source) {
  let next = source;
  let changed = false;

  const debugHook = replaceOnce(
    next,
    `        if (ReactBuildConfig.DEBUG) {\n            WebView.setWebContentsDebuggingEnabled(true)\n        }`,
    `        // Disabled in this app to avoid shipping library-level WebView debugging hooks.`,
    "disable web contents debugging",
  );
  next = debugHook.source;
  changed = changed || debugHook.changed;

  const downloadDestination = replaceOnce(
    next,
    `            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)`,
    `            request.setDestinationInExternalFilesDir(webView.context, Environment.DIRECTORY_DOWNLOADS, fileName)`,
    "use app-scoped downloads directory",
  );
  next = downloadDestination.source;
  changed = changed || downloadDestination.changed;

  return { source: next, changed };
}

function patchModuleSource(source) {
  let next = source;
  let changed = false;

  const noPermissionRequest = replaceOnce(
    next,
    `    public boolean grantFileDownloaderPermissions(String downloadingMessage, String lackPermissionToDownloadMessage) {\n        Activity activity = mContext.getCurrentActivity();\n        // Permission not required for Android Q and above\n        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.P) {\n            return true;\n        }\n\n        boolean result = ContextCompat.checkSelfPermission(activity, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;\n        if (!result && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {\n            PermissionAwareActivity PAactivity = getPermissionAwareActivity();\n            PAactivity.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, FILE_DOWNLOAD_PERMISSION_REQUEST, getWebviewFileDownloaderPermissionListener(downloadingMessage, lackPermissionToDownloadMessage));\n        }\n\n        return result;\n    }`,
    `    public boolean grantFileDownloaderPermissions(String downloadingMessage, String lackPermissionToDownloadMessage) {\n        return true;\n    }`,
    "remove legacy external storage permission flow",
  );
  next = noPermissionRequest.source;
  changed = changed || noPermissionRequest.changed;

  const internalCaptureStorage = replaceOnce(
    next,
    `    public File getCapturedFile(MimeType mimeType) throws IOException {\n        String prefix = \"\";\n        String suffix = \"\";\n        String dir = \"\";\n\n        switch (mimeType) {\n            case IMAGE:\n                prefix = \"image-\";\n                suffix = \".jpg\";\n                dir = Environment.DIRECTORY_PICTURES;\n                break;\n            case VIDEO:\n                prefix = \"video-\";\n                suffix = \".mp4\";\n                dir = Environment.DIRECTORY_MOVIES;\n                break;\n\n            default:\n                break;\n        }\n\n        String filename = prefix + String.valueOf(System.currentTimeMillis()) + suffix;\n        File outputFile = null;\n\n        // for versions below 6.0 (23) we use the old File creation & permissions model\n        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {\n            // only this Directory works on all tested Android versions\n            // ctx.getExternalFilesDir(dir) was failing on Android 5.0 (sdk 21)\n            File storageDir = Environment.getExternalStoragePublicDirectory(dir);\n            outputFile = new File(storageDir, filename);\n        } else {\n            File storageDir = mContext.getExternalFilesDir(null);\n            outputFile = File.createTempFile(prefix, suffix, storageDir);\n        }\n\n        return outputFile;\n    }`,
    `    public File getCapturedFile(MimeType mimeType) throws IOException {\n        String prefix = \"\";\n        String suffix = \"\";\n\n        switch (mimeType) {\n            case IMAGE:\n                prefix = \"image-\";\n                suffix = \".jpg\";\n                break;\n            case VIDEO:\n                prefix = \"video-\";\n                suffix = \".mp4\";\n                break;\n\n            default:\n                break;\n        }\n\n        String filename = prefix + String.valueOf(System.currentTimeMillis()) + suffix;\n        File storageDir = new File(mContext.getCacheDir(), \"webview-capture\");\n        if (!storageDir.exists() && !storageDir.mkdirs()) {\n            throw new IOException(\"Unable to create WebView capture directory\");\n        }\n\n        File outputFile = new File(storageDir, filename);\n        if (!outputFile.exists() && !outputFile.createNewFile()) {\n            throw new IOException(\"Unable to create WebView capture file\");\n        }\n\n        return outputFile;\n    }`,
    "store capture files in internal cache without temp files",
  );
  next = internalCaptureStorage.source;
  changed = changed || internalCaptureStorage.changed;

  return { source: next, changed };
}

function patchFileProviderPaths(source) {
  const externalPathPattern = /<external-path[\s\S]*?\/>/m;
  if (!externalPathPattern.test(source)) {
    if (source.includes('<cache-path name="wv_store" path="." />')) {
      return { source, changed: false, alreadyPatched: true };
    }
    throw new Error("react-native-webview Android patch target not found: file provider external-path");
  }

  return {
    source: source.replace(
      externalPathPattern,
      '<cache-path name="wv_store" path="." />',
    ),
    changed: true,
    alreadyPatched: false,
  };
}

if (!fs.existsSync(managerPath) || !fs.existsSync(modulePath) || !fs.existsSync(fileProviderPathsPath)) {
  console.log("react-native-webview Android source not found, skipping patch");
  process.exit(0);
}

const managerPatched = patchManagerSource(fs.readFileSync(managerPath, "utf8"));
const modulePatched = patchModuleSource(fs.readFileSync(modulePath, "utf8"));
const fileProviderPatched = patchFileProviderPaths(fs.readFileSync(fileProviderPathsPath, "utf8"));

if (managerPatched.changed) {
  fs.writeFileSync(managerPath, managerPatched.source, "utf8");
}

if (modulePatched.changed) {
  fs.writeFileSync(modulePath, modulePatched.source, "utf8");
}

if (fileProviderPatched.changed) {
  fs.writeFileSync(fileProviderPathsPath, fileProviderPatched.source, "utf8");
}

if (!managerPatched.changed && !modulePatched.changed && !fileProviderPatched.changed) {
  console.log("react-native-webview Android patches already applied");
} else {
  console.log("react-native-webview Android patches applied");
}
