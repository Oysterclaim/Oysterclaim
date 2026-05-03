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

function findPackageGradleHomes(packageRoot) {
  return fs
    .readdirSync(packageRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(".gradle-user-home"))
    .map((entry) => path.join(packageRoot, entry.name));
}

function ensureBackup(filePath) {
  const backupPath = `${filePath}.codex-bak`;
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(filePath, backupPath);
  }
}

function matchesNormalizedSuffix(filePath, suffix) {
  return filePath.replace(/\\/g, "/").endsWith(suffix.replace(/\\/g, "/"));
}

function compileJavaTool(outputDir, sourceFiles) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });

  cp.execFileSync(
    "javac",
    [
      "--add-exports",
      "java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED",
      "-d",
      outputDir,
      ...sourceFiles,
    ],
    { stdio: "inherit" },
  );
}

function extractJarEntries(jarPath, outputDir, entryPaths) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  cp.execFileSync("jar", ["xf", jarPath, ...entryPaths], {
    cwd: outputDir,
    stdio: "inherit",
  });
}

function updateJar(jarPath, compiledRoot, classFiles) {
  ensureBackup(jarPath);

  const args = ["uf", jarPath];
  for (const classFile of classFiles) {
    args.push("-C", compiledRoot, classFile);
  }

  cp.execFileSync("jar", args, { stdio: "inherit" });
}

function extractClassesJarFromAar(aarPath, outputDir) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  cp.execFileSync("jar", ["xf", aarPath, "classes.jar"], {
    cwd: outputDir,
    stdio: "inherit",
  });

  const classesJarPath = path.join(outputDir, "classes.jar");
  if (!fs.existsSync(classesJarPath)) {
    throw new Error(`Could not extract classes.jar from ${aarPath}`);
  }

  return classesJarPath;
}

function runJavaTool(classpathRoot, mainClass, args) {
  cp.execFileSync(
    "java",
    [
      "--add-exports",
      "java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED",
      "-cp",
      classpathRoot,
      mainClass,
      ...args,
    ],
    { stdio: "inherit" },
  );
}

function patchJarClassEntryWithStringReplacements(
  jarPath,
  extractionRoot,
  classEntry,
  toolClasspathRoot,
  replacements,
) {
  ensureBackup(jarPath);

  const scratchDir = path.join(
    extractionRoot,
    path.basename(jarPath).replace(/[^a-zA-Z0-9._-]/g, "_"),
  );
  extractJarEntries(jarPath, scratchDir, [classEntry]);

  const classFilePath = path.join(scratchDir, classEntry);
  if (!fs.existsSync(classFilePath)) {
    return false;
  }

  runJavaTool(
    toolClasspathRoot,
    "tools.StringLiteralClassPatcher",
    [
      classFilePath,
      ...replacements.flatMap(([oldValue, newValue]) => [oldValue, newValue]),
    ],
  );
  updateJar(jarPath, scratchDir, [classEntry]);
  return true;
}

function patchAarClassesWithStringReplacements(
  aarPath,
  extractionRoot,
  classEntries,
  toolClasspathRoot,
  replacements,
) {
  ensureBackup(aarPath);

  const scratchDir = path.join(
    extractionRoot,
    path.basename(aarPath).replace(/[^a-zA-Z0-9._-]/g, "_"),
  );
  const classesJarPath = extractClassesJarFromAar(aarPath, scratchDir);

  let changed = false;
  for (const classEntry of classEntries) {
    changed =
      patchJarClassEntryWithStringReplacements(
        classesJarPath,
        path.join(extractionRoot, "aar-classes"),
        classEntry,
        toolClasspathRoot,
        replacements,
      ) || changed;
  }

  if (changed) {
    cp.execFileSync("jar", ["uf", aarPath, "-C", scratchDir, "classes.jar"], {
      stdio: "inherit",
    });
  }

  return changed;
}

const packageRoot = process.cwd();
const packageGradleHomes = findPackageGradleHomes(packageRoot);
const explicitGradleHome = process.env.GRADLE_USER_HOME && path.resolve(process.env.GRADLE_USER_HOME);
const gradleHomes = explicitGradleHome
  ? [explicitGradleHome]
  : uniquePaths([
      "C:\\g",
      path.join(os.homedir(), ".gradle"),
      ...packageGradleHomes,
    ]);
const gradleTransformRoots = gradleHomes.map((home) => path.join(home, "caches", "8.14.3", "transforms"));
const moduleCacheRoots = gradleHomes.map((home) => path.join(home, "caches", "modules-2", "files-2.1"));

const reactRuntimeJars = findAllFiles(gradleTransformRoots, "react-android-0.81.5-release-runtime.jar");
const reactTransformedClassesJars = findAllFiles(gradleTransformRoots, "classes.jar").filter((jarPath) =>
  matchesNormalizedSuffix(jarPath, "react-android-0.81.5-release/jars/classes.jar"),
);
const reactAars = findAllFiles(moduleCacheRoots, "react-android-0.81.5-release.aar");

if (reactRuntimeJars.length === 0 && reactTransformedClassesJars.length === 0 && reactAars.length === 0) {
  console.warn("Skipping patch: no react-android runtime jar, transformed classes.jar, or AAR found");
  process.exit(0);
}

const sourceRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", "src");
const buildRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", ".build-react-ghost-strings");
const javaToolSourceFiles = [
  path.join(sourceRoot, "tools", "StringLiteralClassPatcher.java"),
];
const javaToolsBuildDir = path.join(buildRoot, "java-tools");
const extractionRoot = path.join(buildRoot, "jar-extracted");
const replacements = [
  ["Could not connect to development server.", "Could not connect to app server."],
  ["URL: ", "Endpoint: "],
  ["\n                    \n                    URL: ", "\n                    \n                    Endpoint: "],
  ["Could not parse DebugServerException from: ", "Could not parse server exception from: "],
];
const classEntries = [
  path.join("com", "facebook", "react", "devsupport", "BundleDownloader.class"),
  path.join("com", "facebook", "react", "devsupport", "BundleDownloader$Companion.class"),
  path.join("com", "facebook", "react", "devsupport", "BundleDownloader$downloadBundleFromURL$1.class"),
  path.join("com", "facebook", "react", "devsupport", "BundleDownloader$processMultipartResponse$completed$1.class"),
  path.join("com", "facebook", "react", "common", "DebugServerException.class"),
  path.join("com", "facebook", "react", "common", "DebugServerException$Companion.class"),
];

compileJavaTool(javaToolsBuildDir, javaToolSourceFiles);

for (const jarPath of [...reactRuntimeJars, ...reactTransformedClassesJars]) {
  for (const classEntry of classEntries) {
    patchJarClassEntryWithStringReplacements(
      jarPath,
      extractionRoot,
      classEntry,
      javaToolsBuildDir,
      replacements,
    );
  }
}

for (const aarPath of reactAars) {
  patchAarClassesWithStringReplacements(
    aarPath,
    extractionRoot,
    classEntries,
    javaToolsBuildDir,
    replacements,
  );
}

console.log("Patched React Android ghost strings in runtime jars, transformed classes jars, and source AARs");
