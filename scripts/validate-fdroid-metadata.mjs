#!/usr/bin/env node
/**
 * Local checks mirroring fdroiddata CI before push.
 * Usage: node scripts/validate-fdroid-metadata.mjs [path-to-fdroiddata-clone]
 */
import { copyFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const fdroiddata =
  process.argv[2] ||
  process.env.FDROIDDATA_DIR ||
  join(process.env.USERPROFILE || "", "Downloads", "fdroiddata-oysterclaim");
const metadataFile = join(fdroiddata, "metadata", "com.oysterclaim.app.yml");
const templateFile = join(root, "fdroid", "metadata", "com.oysterclaim.app.fdroid.yml");
const schemaFile = join(fdroiddata, "schemas", "metadata.json");

if (!existsSync(metadataFile)) {
  console.error(`Missing ${metadataFile}`);
  process.exit(1);
}

const pyScripts =
  process.env.LOCALAPPDATA &&
  join(
    process.env.LOCALAPPDATA,
    "Packages",
    "PythonSoftwareFoundation.Python.3.11_qbz5n2kfra8p0",
    "LocalCache",
    "local-packages",
    "Python311",
    "Scripts",
  );

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  return r.status ?? 1;
}

function parseYamlScalar(text, key) {
  const m = text.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, "m"));
  return m ? m[1].trim() : null;
}

let failed = false;

console.log("=== template sync (upstream fdroid yml vs fdroiddata) ===");
if (existsSync(templateFile)) {
  const a = readFileSync(templateFile, "utf8").replace(/\r\n/g, "\n");
  const b = readFileSync(metadataFile, "utf8").replace(/\r\n/g, "\n");
  if (a !== b) {
    console.error("MISMATCH: fdroid/metadata/com.oysterclaim.app.fdroid.yml != fdroiddata metadata");
    failed = true;
  } else {
    console.log("ok — files match");
  }
}

const meta = readFileSync(metadataFile, "utf8");
const commit = parseYamlScalar(meta, "commit");
const tagPattern = (parseYamlScalar(meta, "UpdateCheckMode") || "").replace(/^Tags\s+/, "");

console.log("\n=== pinned commit on GitHub ===");
if (commit) {
  const rev = run("git", ["ls-remote", "https://github.com/Oysterclaim/oysterclaim.git", commit], {
    stdio: "pipe",
  });
  if (rev !== 0) {
    console.error(`commit ${commit} not found on GitHub`);
    failed = true;
  } else {
    console.log(`ok — ${commit}`);
  }
}

console.log("\n=== tag regex vs remote tags ===");
if (tagPattern) {
  const re = new RegExp(tagPattern);
  const tags = spawnSync(
    "git",
    ["ls-remote", "--tags", "https://github.com/Oysterclaim/oysterclaim.git"],
    { encoding: "utf8" },
  );
  const names = (tags.stdout || "")
    .split("\n")
    .map((line) => line.split("\t")[1])
    .filter(Boolean)
    .map((ref) => ref.replace("refs/tags/", ""))
    .filter((t) => !t.endsWith("^{}"));
  const matching = names.filter((t) => re.test(t));
  if (matching.length === 0) {
    console.error(`no tags match /${tagPattern}/ (have: ${names.slice(0, 8).join(", ")})`);
    failed = true;
  } else {
    console.log(`ok — ${matching.length} tag(s), latest: ${matching.sort().at(-1)}`);
  }
}

console.log("\n=== upstream CI at pinned commit ===");
if (commit) {
  const gh = run(
    "gh",
    [
      "api",
      `repos/Oysterclaim/oysterclaim/commits/${commit}/check-runs`,
      "-q",
      '.check_runs[] | select(.name=="compile-android-flavors") | .conclusion',
    ],
    { stdio: "pipe" },
  );
  if (gh !== 0) {
    console.log("(skip — gh not available or no check runs)");
  } else {
    const out = spawnSync(
      "gh",
      [
        "api",
        `repos/Oysterclaim/oysterclaim/commits/${commit}/check-runs`,
        "-q",
        '.check_runs[] | select(.name=="compile-android-flavors") | .conclusion',
      ],
      { encoding: "utf8" },
    );
    const conclusion = (out.stdout || "").trim();
    if (conclusion === "success") {
      console.log("ok — compile-android-flavors succeeded at pinned commit");
    } else {
      console.error(`compile-android-flavors: ${conclusion || "missing"}`);
      failed = true;
    }
  }
}

if (meta.includes("submodules: false")) {
  console.error("\ninvalid: submodules: false (omit or use true only)");
  failed = true;
}

console.log("\n=== check-jsonschema (fdroiddata CI) ===");
const cjs = pyScripts ? join(pyScripts, "check-jsonschema.exe") : "check-jsonschema";
if (run(cjs, ["--schemafile", schemaFile, metadataFile]) !== 0) failed = true;

console.log("\n=== fdroid rewritemeta (fdroiddata CI) ===");
const fdroidExe = pyScripts ? join(pyScripts, "fdroid.exe") : "fdroid";
if (process.platform === "win32") {
  console.log(
    "skip on Windows — CI uses Linux yq line breaks; metadata is hand-formatted to match GitLab CI",
  );
} else {
  const rewritemeta = spawnSync(fdroidExe, ["rewritemeta", "com.oysterclaim.app"], {
    cwd: fdroiddata,
    encoding: "utf8",
  });
  if (rewritemeta.status !== 0) {
    console.error(rewritemeta.stderr || rewritemeta.stdout);
    failed = true;
  } else {
    const diff = spawnSync("git", ["diff", "--quiet", "metadata/com.oysterclaim.app.yml"], {
      cwd: fdroiddata,
      encoding: "utf8",
    });
    if (diff.status !== 0) {
      console.error("rewritemeta would change metadata — run: fdroid rewritemeta com.oysterclaim.app");
      failed = true;
    } else {
      console.log("ok — canonical formatting");
    }
  }
}

console.log("\n=== fdroid lint ===");
const harness = join(root, "fdroid", "lint-harness");
const metadataDest = join(harness, "metadata", "com.oysterclaim.app.yml");
mkdirSync(dirname(metadataDest), { recursive: true });
copyFileSync(templateFile, metadataDest);
if (
  run(fdroidExe, ["lint", "com.oysterclaim.app"], {
    cwd: harness,
    env: { ...process.env, FDROID_DATA: harness },
  }) !== 0
) {
  failed = true;
}

if (failed) {
  console.error("\nFAILED — fix before pushing fdroiddata");
} else {
  console.log("\nAll local pre-push checks passed");
}
process.exit(failed ? 1 : 0);
