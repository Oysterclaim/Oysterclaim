#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const WEB_DIST = path.join(ROOT, "webapp", "dist");
const SITE_DIR = path.join(ROOT, "site");
const OUT_DIR = path.join(ROOT, "webapp-pages-dist");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  ensureDir(dir);
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    ensureDir(dest);
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
    return;
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
}

function rewriteTextFile(filePath, replacers) {
  const original = fs.readFileSync(filePath, "utf8");
  let next = original;
  for (const [searchValue, replaceValue] of replacers) {
    next = next.split(searchValue).join(replaceValue);
  }
  if (next !== original) {
    fs.writeFileSync(filePath, next, "utf8");
  }
}

function rewriteTextFilesRecursive(dir, replacers) {
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || !fs.existsSync(current)) continue;
    const stat = fs.statSync(current);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(current)) {
        stack.push(path.join(current, entry));
      }
      continue;
    }
    if (!/\.(html|js|json|map|css|txt)$/i.test(current)) continue;
    rewriteTextFile(current, replacers);
  }
}

function writeText(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, value, "utf8");
}

function main() {
  if (!fs.existsSync(WEB_DIST)) {
    throw new Error(`Missing web export at ${WEB_DIST}. Run "npx expo export --platform web" from webapp first.`);
  }

  cleanDir(OUT_DIR);
  copyRecursive(WEB_DIST, OUT_DIR);

  const expoAssetsNodeModulesSrc = path.join(OUT_DIR, "assets", "_node_modules");
  const expoAssetsNodeModulesSafeDest = path.join(OUT_DIR, "assets", "vendor_node_modules");
  if (fs.existsSync(expoAssetsNodeModulesSrc)) {
    copyRecursive(expoAssetsNodeModulesSrc, expoAssetsNodeModulesSafeDest);
    rewriteTextFilesRecursive(OUT_DIR, [["/assets/_node_modules/", "/assets/vendor_node_modules/"]]);
  }

  const authSrc = path.join(SITE_DIR, "auth");
  if (fs.existsSync(authSrc)) {
    copyRecursive(authSrc, path.join(OUT_DIR, "auth"));
  }

  const privacySrc = path.join(SITE_DIR, "privacy.html");
  if (fs.existsSync(privacySrc)) {
    copyRecursive(privacySrc, path.join(OUT_DIR, "privacy", "index.html"));
    copyRecursive(privacySrc, path.join(OUT_DIR, "privacy.html"));
  }

  const opsSrc = path.join(SITE_DIR, "ops-dashboard-v2.html");
  if (fs.existsSync(opsSrc)) {
    copyRecursive(opsSrc, path.join(OUT_DIR, "ops-dashboard-v2.html"));
  }

  writeText(
    path.join(OUT_DIR, "_redirects"),
    [
      "/auth/gmail /auth/gmail/index.html 200",
      "/privacy /privacy/index.html 200",
      "/ops-dashboard-v2 /ops-dashboard-v2.html 200",
      "/* /index.html 200",
      "",
    ].join("\n"),
  );

  console.log(`Prepared ${path.relative(ROOT, OUT_DIR)}`);
}

main();
