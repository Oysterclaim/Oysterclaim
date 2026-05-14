const fs = require("node:fs");
const path = require("node:path");

const assetPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo",
  "node_modules",
  "expo-asset",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "asset",
  "AssetModule.kt",
);

const fileSystemFilePath = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo-file-system",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "filesystem",
  "FileSystemFile.kt",
);

const fileSystemLegacyPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo-file-system",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "filesystem",
  "legacy",
  "FileSystemLegacyModule.kt",
);

function replaceOnce(source, before, after, label) {
  if (source.includes(after)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo Android MD5 patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

function replaceAll(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo Android MD5 patch target not found: ${label}`);
  }

  return {
    source: source.split(before).join(after),
    changed: true,
  };
}

function patchAssetModule(source) {
  let next = source;
  let changed = false;

  const renameFilePathHash = replaceOnce(
    next,
    `private fun getMD5HashOfFilePath(uri: URI): String {`,
    `private fun getSha256HashOfFilePath(uri: URI): String {`,
    "rename asset file path hash helper",
  );
  next = renameFilePathHash.source;
  changed = changed || renameFilePathHash.changed;

  const renameFileContentHash = replaceOnce(
    next,
    `private fun getMD5HashOfFileContent(file: File): String? {`,
    `private fun getSha256HashOfFileContent(file: File): String? {`,
    "rename asset file content hash helper",
  );
  next = renameFileContentHash.source;
  changed = changed || renameFileContentHash.changed;

  const swapDigestAlgorithm = replaceAll(
    next,
    `MessageDigest.getInstance("MD5")`,
    `MessageDigest.getInstance("SHA-256")`,
    "swap asset digest algorithm",
  );
  next = swapDigestAlgorithm.source;
  changed = changed || swapDigestAlgorithm.changed;

  const updateCacheIdCall = replaceOnce(
    next,
    `val cacheFileId = md5Hash ?: getMD5HashOfFilePath(uri)`,
    `val cacheFileId = md5Hash ?: getSha256HashOfFilePath(uri)`,
    "update asset cache id hash helper call",
  );
  next = updateCacheIdCall.source;
  changed = changed || updateCacheIdCall.changed;

  const updateContentHashCall = replaceOnce(
    next,
    `if (md5Hash == null || md5Hash == getMD5HashOfFileContent(localUrl)) {`,
    `if (md5Hash == null || md5Hash == getSha256HashOfFileContent(localUrl)) {`,
    "update asset file content hash helper call",
  );
  next = updateContentHashCall.source;
  changed = changed || updateContentHashCall.changed;

  return { source: next, changed };
}

function patchFileSystemFile(source) {
  return replaceOnce(
    source,
    `MessageDigest.getInstance("MD5")`,
    `MessageDigest.getInstance("SHA-256")`,
    "swap file system file digest algorithm",
  );
}

function patchFileSystemLegacy(source) {
  let next = source;
  let changed = false;

  const removeHexImport = replaceOnce(
    next,
    `import org.apache.commons.codec.binary.Hex\n`,
    ``,
    "remove unused Hex import",
  );
  next = removeHexImport.source;
  changed = changed || removeHexImport.changed;

  const updateInlineDigest = replaceOnce(
    next,
    `              val md5bytes = DigestUtils.md5(inputStream)\n              putString("md5", String(Hex.encodeHex(md5bytes)))`,
    `              putString("md5", DigestUtils.sha256Hex(inputStream))`,
    "swap inline legacy digest helper",
  );
  next = updateInlineDigest.source;
  changed = changed || updateInlineDigest.changed;

  const updateDigestFunction = replaceOnce(
    next,
    `  private fun md5(file: File): String {\n    val inputStream: InputStream = FileInputStream(file)\n    return inputStream.use {\n      val md5bytes = DigestUtils.md5(it)\n      String(Hex.encodeHex(md5bytes))\n    }\n  }`,
    `  private fun md5(file: File): String {\n    val inputStream: InputStream = FileInputStream(file)\n    return inputStream.use {\n      DigestUtils.sha256Hex(it)\n    }\n  }`,
    "swap legacy digest function",
  );
  next = updateDigestFunction.source;
  changed = changed || updateDigestFunction.changed;

  return { source: next, changed };
}

const targets = [
  { path: assetPath, patch: patchAssetModule },
  { path: fileSystemFilePath, patch: patchFileSystemFile },
  { path: fileSystemLegacyPath, patch: patchFileSystemLegacy },
];

let anyChanged = false;

for (const target of targets) {
  if (!fs.existsSync(target.path)) {
    console.log("Expo Android MD5 patch target not found, skipping:", path.relative(path.join(__dirname, ".."), target.path));
    continue;
  }

  const original = fs.readFileSync(target.path, "utf8");
  const result = target.patch(original);
  if (result.changed) {
    fs.writeFileSync(target.path, result.source, "utf8");
    anyChanged = true;
  }
}

if (anyChanged) {
  console.log("Expo Android MD5 patches applied");
} else {
  console.log("Expo Android MD5 patches already applied");
}
