const fs = require("fs");
const os = require("os");
const path = require("path");
const cp = require("child_process");

function uniquePaths(paths) {
  return Array.from(new Set(paths.filter(Boolean)));
}

function walkFiles(rootDir, filename, results = []) {
  if (!fs.existsSync(rootDir)) {
    return results;
  }

  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const entryPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(entryPath, filename, results);
    } else if (entry.isFile() && entry.name === filename) {
      results.push(entryPath);
    }
  }

  return results;
}

function findAllFiles(searchRoots, filename) {
  const results = [];
  for (const root of searchRoots) {
    walkFiles(root, filename, results);
  }
  return uniquePaths(results);
}

function matchesNormalizedSuffix(filePath, suffix) {
  return filePath.replace(/\\/g, "/").endsWith(suffix.replace(/\\/g, "/"));
}

function ensureBackup(filePath) {
  const backupPath = `${filePath}.codex-bak`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(filePath, backupPath);
  }
}

function compileSources(outputDir, classpathEntries, sourceFiles) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });

  const args = ["--release", "8"];
  const filteredClasspath = classpathEntries.filter(Boolean);
  if (filteredClasspath.length > 0) {
    args.push("-classpath", filteredClasspath.join(path.delimiter));
  }
  args.push("-d", outputDir, ...sourceFiles);

  cp.execFileSync("javac", args, { stdio: "inherit" });
}

function updateJar(jarPath, compiledRoot, classFiles) {
  ensureBackup(jarPath);
  cp.execFileSync("jar", ["uf", jarPath, ...classFiles.flatMap((classFile) => ["-C", compiledRoot, classFile])], {
    stdio: "inherit",
  });
}

const packageRoot = process.cwd();
const explicitGradleHome = process.env.GRADLE_USER_HOME && path.resolve(process.env.GRADLE_USER_HOME);
const gradleHomes = explicitGradleHome
  ? [explicitGradleHome]
  : uniquePaths([
      "C:\\g",
      path.join(os.homedir(), ".gradle"),
    ]);
const gradleTransformRoots = gradleHomes.map((home) => path.join(home, "caches", "8.14.3", "transforms"));
const moduleCacheRoots = gradleHomes.map((home) => path.join(home, "caches", "modules-2", "files-2.1"));

const fbcoreTransformedClassesJars = findAllFiles(gradleTransformRoots, "classes.jar").filter((jarPath) =>
  matchesNormalizedSuffix(jarPath, "fbcore-3.6.0/jars/classes.jar"),
);
const fbcoreModuleJars = findAllFiles(moduleCacheRoots, "fbcore-3.6.0.jar");
const allFbcoreJars = uniquePaths([...fbcoreTransformedClassesJars, ...fbcoreModuleJars]);

if (allFbcoreJars.length === 0) {
  throw new Error("Could not find fbcore jars to patch");
}

const sourceRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", "src");
const buildRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", ".build", "fbcore-logging");
const sourceFiles = [
  path.join(sourceRoot, "com", "facebook", "common", "logging", "FLogDefaultLoggingDelegate.java"),
];
const classFiles = [
  path.join("com", "facebook", "common", "logging", "FLogDefaultLoggingDelegate.class"),
];

compileSources(buildRoot, [allFbcoreJars[0]], sourceFiles);

for (const jarPath of allFbcoreJars) {
  updateJar(jarPath, buildRoot, classFiles);
}

console.log("Patched fbcore logging jars");
