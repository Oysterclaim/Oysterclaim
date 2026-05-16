const fs = require("node:fs");
const path = require("node:path");

const digestAlgorithmPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "expo-crypto",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "crypto",
  "DigestAlgorithm.kt",
);

function replaceOnce(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo Android SHA-1 patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

if (!fs.existsSync(digestAlgorithmPath)) {
  console.log("Expo Android SHA-1 patch target not found, skipping:", path.relative(path.join(__dirname, ".."), digestAlgorithmPath));
  process.exit(0);
}

const original = fs.readFileSync(digestAlgorithmPath, "utf8");
let next = original;
let changed = false;

const sha1Result = replaceOnce(
  next,
  `  SHA1("SHA-1"),\n`,
  ``,
  "remove SHA1 digest algorithm",
);
next = sha1Result.source;
changed = changed || sha1Result.changed;

const md5Result = replaceOnce(
  next,
  `  MD5("MD5"),\n`,
  ``,
  "remove MD5 digest algorithm",
);
next = md5Result.source;
changed = changed || md5Result.changed;

if (changed) {
  fs.writeFileSync(digestAlgorithmPath, next, "utf8");
  console.log("Expo Android digest algorithm patches applied");
} else {
  console.log("Expo Android digest algorithm patches already applied");
}
