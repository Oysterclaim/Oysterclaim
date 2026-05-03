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

function findFirstFile(searchRoots, filename) {
  for (const root of searchRoots) {
    const matches = walkFiles(root, filename, []);
    if (matches.length > 0) {
      return matches[0];
    }
  }

  return null;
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

function findLatestAndroidJar(androidSdkPlatformsDir) {
  const candidates = fs
    .readdirSync(androidSdkPlatformsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(androidSdkPlatformsDir, entry.name, "android.jar"))
    .filter((jarPath) => fs.existsSync(jarPath))
    .sort()
    .reverse();

  if (candidates.length === 0) {
    throw new Error("Could not find android.jar");
  }

  return candidates[0];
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

function updateAarClassesJar(aarPath, compiledRoot, classFiles) {
  ensureBackup(aarPath);

  const scratchDir = path.join(
    os.tmpdir(),
    "codex-aar-patches",
    `${path.basename(aarPath).replace(/[^a-zA-Z0-9._-]/g, "_")}-${process.pid}`,
  );
  const classesJarPath = extractClassesJarFromAar(aarPath, scratchDir);
  updateJar(classesJarPath, compiledRoot, classFiles);
  cp.execFileSync("jar", ["uf", aarPath, "-C", scratchDir, "classes.jar"], {
    stdio: "inherit",
  });
}

function extractJarEntries(jarPath, outputDir, entryPaths) {
  fs.rmSync(outputDir, { recursive: true, force: true });
  fs.mkdirSync(outputDir, { recursive: true });
  cp.execFileSync("jar", ["xf", jarPath, ...entryPaths], {
    cwd: outputDir,
    stdio: "inherit",
  });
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

function patchJarClassEntriesWithJavaTool(jarPath, extractionRoot, classEntries, toolClasspathRoot, mainClass) {
  ensureBackup(jarPath);

  const scratchDir = path.join(
    extractionRoot,
    path.basename(jarPath).replace(/[^a-zA-Z0-9._-]/g, "_"),
  );
  extractJarEntries(jarPath, scratchDir, classEntries);

  const extractedPaths = classEntries
    .map((entry) => path.join(scratchDir, entry))
    .filter((entryPath) => fs.existsSync(entryPath));

  if (extractedPaths.length === 0) {
    return false;
  }

  runJavaTool(toolClasspathRoot, mainClass, extractedPaths);
  updateJar(jarPath, scratchDir, classEntries.filter((entry) => fs.existsSync(path.join(scratchDir, entry))));
  return true;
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
const gradleTransformRoots = gradleHomes.map((home) =>
  path.join(home, "caches", "8.14.3", "transforms"),
);
const moduleCacheRoots = gradleHomes.map((home) =>
  path.join(home, "caches", "modules-2", "files-2.1"),
);
const androidSdkPlatformsDir = path.join(
  os.homedir(),
  "AppData",
  "Local",
  "Android",
  "Sdk",
  "platforms",
);

const reactRuntimeJars = findAllFiles(
  gradleTransformRoots,
  "react-android-0.81.5-release-runtime.jar",
);
const reactTransformedClassesJars = findAllFiles(gradleTransformRoots, "classes.jar").filter((jarPath) =>
  matchesNormalizedSuffix(jarPath, "react-android-0.81.5-release/jars/classes.jar"),
);
const reactAars = findAllFiles(moduleCacheRoots, "react-android-0.81.5-release.aar");
const cryptoRuntimeJars = findAllFiles(
  gradleTransformRoots,
  "expo.modules.crypto-15.0.8-runtime.jar",
);
const cryptoTransformedClassesJars = findAllFiles(gradleTransformRoots, "classes.jar").filter((jarPath) =>
  matchesNormalizedSuffix(jarPath, "expo.modules.crypto-15.0.8/jars/classes.jar"),
);
const cryptoAars = uniquePaths([
  ...findAllFiles(moduleCacheRoots, "expo.modules.crypto-15.0.8.aar"),
  path.join(
    packageRoot,
    "node_modules",
    "expo-crypto",
    "local-maven-repo",
    "host",
    "exp",
    "exponent",
    "expo.modules.crypto",
    "15.0.8",
    "expo.modules.crypto-15.0.8.aar",
  ),
]).filter((aarPath) => fs.existsSync(aarPath));
const okhttpJar = findFirstFile(moduleCacheRoots, "okhttp-4.9.2.jar");
const allOkhttpJars = uniquePaths([
  ...findAllFiles(moduleCacheRoots, "okhttp-4.9.2.jar"),
  ...findAllFiles(moduleCacheRoots, "okhttp-4.12.0.jar"),
  ...findAllFiles(gradleTransformRoots, "instrumented-okhttp-4.9.2.jar"),
  ...findAllFiles(gradleTransformRoots, "instrumented-okhttp-4.12.0.jar"),
]);
const okioJar =
  findFirstFile(moduleCacheRoots, "okio-2.9.0.jar") ||
  findFirstFile(moduleCacheRoots, "okio-jvm-3.9.1.jar") ||
  findFirstFile(moduleCacheRoots, "okio-jvm-3.9.0.jar") ||
  findFirstFile(moduleCacheRoots, "okio-jvm-3.6.0.jar");
const kotlinStdlibJars = uniquePaths([
  ...findAllFiles(moduleCacheRoots, "kotlin-stdlib-2.1.20.jar"),
  ...findAllFiles(gradleTransformRoots, "instrumented-kotlin-stdlib-2.1.20.jar"),
]);
const kotlinStdlibJdk8Jars = uniquePaths([
  ...findAllFiles(moduleCacheRoots, "kotlin-stdlib-jdk8-2.1.20.jar"),
  ...findAllFiles(gradleTransformRoots, "instrumented-kotlin-stdlib-jdk8-2.1.20.jar"),
]);
const androidJar = findLatestAndroidJar(androidSdkPlatformsDir);

if (reactRuntimeJars.length === 0 && reactTransformedClassesJars.length === 0 && reactAars.length === 0) {
  throw new Error("Could not find any react-android runtime jar, transformed classes.jar, or AAR");
}

if (cryptoRuntimeJars.length === 0 && cryptoTransformedClassesJars.length === 0 && cryptoAars.length === 0) {
  throw new Error("Could not find any expo.modules.crypto runtime jar, transformed classes.jar, or AAR");
}

if (!okhttpJar || !okioJar) {
  throw new Error("Could not find okhttp/okio jars for RequestBodyUtil compilation");
}

const sourceRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", "src");
const buildRoot = path.join(packageRoot, "scripts", "runtime-jar-patches", ".build");
const extractedRoot = path.join(buildRoot, "extracted");
const reactSourceFiles = [
  path.join(sourceRoot, "com", "facebook", "react", "modules", "network", "RequestBodyUtil.java"),
  path.join(sourceRoot, "com", "facebook", "react", "common", "DebugServerException.java"),
];
const cryptoSourceFiles = [
  path.join(sourceRoot, "expo", "modules", "crypto", "DigestAlgorithm.java"),
  path.join(sourceRoot, "expo", "modules", "kotlin", "types", "Enumerable.java"),
];
const javaToolSourceFiles = [
  path.join(sourceRoot, "tools", "RandomToSecureRandomClassPatcher.java"),
];

const reactCompileJar =
  reactRuntimeJars[0] ||
  reactTransformedClassesJars[0] ||
  (reactAars[0]
    ? extractClassesJarFromAar(reactAars[0], path.join(extractedRoot, "react-android"))
    : null);

const reactBuildDir = path.join(buildRoot, "react");
compileSources(
  reactBuildDir,
  [reactCompileJar, androidJar, okhttpJar, okioJar],
  reactSourceFiles,
);

const cryptoBuildDir = path.join(buildRoot, "crypto");
compileSources(cryptoBuildDir, [], cryptoSourceFiles);

const javaToolsBuildDir = path.join(buildRoot, "java-tools");
compileJavaTool(javaToolsBuildDir, javaToolSourceFiles);

const reactClassFiles = [
  path.join("com", "facebook", "react", "modules", "network", "RequestBodyUtil.class"),
  path.join("com", "facebook", "react", "modules", "network", "RequestBodyUtil$1.class"),
  path.join("com", "facebook", "react", "common", "DebugServerException.class"),
  path.join("com", "facebook", "react", "common", "DebugServerException$Companion.class"),
];
const cryptoClassFiles = [path.join("expo", "modules", "crypto", "DigestAlgorithm.class")];
const kotlinStdlibClassFiles = [
  path.join("kotlin", "random", "AbstractPlatformRandom.class"),
  path.join("kotlin", "random", "FallbackThreadLocalRandom.class"),
];
const kotlinStdlibJdk8ClassFiles = [path.join("kotlin", "random", "jdk8", "PlatformThreadLocalRandom.class")];
const okhttpClassFiles = [
  path.join("okhttp3", "OkHttpClient.class"),
  path.join("okhttp3", "internal", "ws", "RealWebSocket.class"),
  path.join("okhttp3", "internal", "ws", "WebSocketWriter.class"),
];
const asmExtractRoot = path.join(buildRoot, "asm-extracted");

for (const jarPath of reactRuntimeJars) {
  updateJar(jarPath, reactBuildDir, reactClassFiles);
}

for (const jarPath of reactTransformedClassesJars) {
  updateJar(jarPath, reactBuildDir, reactClassFiles);
}

for (const aarPath of reactAars) {
  updateAarClassesJar(aarPath, reactBuildDir, reactClassFiles);
}

for (const jarPath of cryptoRuntimeJars) {
  updateJar(jarPath, cryptoBuildDir, cryptoClassFiles);
}

for (const jarPath of cryptoTransformedClassesJars) {
  updateJar(jarPath, cryptoBuildDir, cryptoClassFiles);
}

for (const aarPath of cryptoAars) {
  updateAarClassesJar(aarPath, cryptoBuildDir, cryptoClassFiles);
}

for (const jarPath of kotlinStdlibJars) {
  patchJarClassEntriesWithJavaTool(
    jarPath,
    asmExtractRoot,
    kotlinStdlibClassFiles,
    javaToolsBuildDir,
    "tools.RandomToSecureRandomClassPatcher",
  );
}

for (const jarPath of kotlinStdlibJdk8Jars) {
  patchJarClassEntriesWithJavaTool(
    jarPath,
    asmExtractRoot,
    kotlinStdlibJdk8ClassFiles,
    javaToolsBuildDir,
    "tools.RandomToSecureRandomClassPatcher",
  );
}

for (const jarPath of allOkhttpJars) {
  patchJarClassEntriesWithJavaTool(
    jarPath,
    asmExtractRoot,
    okhttpClassFiles,
    javaToolsBuildDir,
    "tools.RandomToSecureRandomClassPatcher",
  );
}

console.log("Patched Android runtime jars, transformed classes jars, source AARs, and RNG hotspots");
