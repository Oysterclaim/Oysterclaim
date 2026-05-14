const fs = require("node:fs");
const path = require("node:path");

function replaceOnce(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`Expo Android logging patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

function patchFile(filePath, transform) {
  if (!fs.existsSync(filePath)) {
    console.log("Expo Android logging patch target not found, skipping:", path.relative(path.join(__dirname, ".."), filePath));
    return false;
  }

  const original = fs.readFileSync(filePath, "utf8");
  const result = transform(original);
  if (result.changed) {
    fs.writeFileSync(filePath, result.source, "utf8");
    return true;
  }
  return false;
}

const packageRoot = path.join(__dirname, "..");

const appLoaderProviderPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "apploader",
  "AppLoaderProvider.kt",
);

const osLogHandlerPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "core",
  "logging",
  "OSLogHandler.kt",
);

const activityResultRegistryPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "kotlin",
  "activityresult",
  "AppContextActivityResultRegistry.kt",
);

const edgeToEdgePackagePath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "kotlin",
  "edgeToEdge",
  "EdgeToEdgePackage.kt",
);

const uiManagerModuleWrapperPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "adapters",
  "react",
  "services",
  "UIManagerModuleWrapper.java",
);

const networkInspectPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "kotlin",
  "devtools",
  "ExpoNetworkInspectOkHttpInterceptors.kt",
);

const viewDefinitionBuilderPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "kotlin",
  "views",
  "ViewDefinitionBuilder.kt",
);

const expoModulesHelperPath = path.join(
  packageRoot,
  "node_modules",
  "expo-modules-core",
  "android",
  "src",
  "main",
  "java",
  "expo",
  "modules",
  "kotlin",
  "ExpoModulesHelper.kt",
);

const fileSystemLegacyPath = path.join(
  packageRoot,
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

let changed = false;

changed =
  patchFile(appLoaderProviderPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove AppLoaderProvider Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const catchResult = replaceOnce(
      next,
      `      } catch (e: Exception) {\n        Log.e("Expo", "Cannot initialize app loader. " + e.message)\n        e.printStackTrace()\n        return null\n      }\n`,
      `      } catch (_: Exception) {\n        return null\n      }\n`,
      "remove AppLoaderProvider logging catch block",
    );
    next = catchResult.source;
    fileChanged = fileChanged || catchResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(osLogHandlerPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n\n`,
      ``,
      "remove OSLogHandler Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const bodyResult = replaceOnce(
      next,
      `    when (LogType.toOSLogType(type)) {\n      Log.DEBUG -> Log.d(category, message, cause)\n      Log.INFO -> Log.i(category, message, cause)\n      Log.WARN -> Log.w(category, message, cause)\n      Log.ERROR -> Log.e(category, message, cause)\n      Log.ASSERT -> Log.e(category, message, cause)\n    }\n`,
      ``,
      "remove OSLogHandler Android logging body",
    );
    next = bodyResult.source;
    fileChanged = fileChanged || bodyResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(activityResultRegistryPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove AppContextActivityResultRegistry Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const pendingResult = replaceOnce(
      next,
      `    if (pendingResults.containsKey(key)) {\n      Log.w(TAG, "Dropping pending result for request $key : \${pendingResults.safeGetParcelable<ActivityResult>(key)}")\n      pendingResults.remove(key)\n    }\n`,
      `    if (pendingResults.containsKey(key)) {\n      pendingResults.remove(key)\n    }\n`,
      "remove AppContextActivityResultRegistry pending-result logging",
    );
    next = pendingResult.source;
    fileChanged = fileChanged || pendingResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(edgeToEdgePackagePath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove EdgeToEdgePackage Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const catchResult = replaceOnce(
      next,
      `  }.onFailure {\n    Log.e("EdgeToEdgePackage", "Failed to invoke '$methodName' on $windowUtilClassName", it)\n  }.getOrNull()\n`,
      `  }.onFailure {\n  }.getOrNull()\n`,
      "remove EdgeToEdgePackage logging on failure",
    );
    next = catchResult.source;
    fileChanged = fileChanged || catchResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(uiManagerModuleWrapperPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log;\n`,
      ``,
      "remove UIManagerModuleWrapper Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const logResult = replaceOnce(
      next,
      `            } else {\n              Log.w("E_INVALID_TAG", "Provided tag is of class " + key.getClass() + " whereas React expects tags to be integers. Are you sure you're providing proper argument to addUIBlock?");\n            }\n`,
      `            }\n`,
      "remove UIManagerModuleWrapper invalid tag logging",
    );
    next = logResult.source;
    fileChanged = fileChanged || logResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(networkInspectPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove ExpoNetworkInspector Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const catchResult = replaceOnce(
      next,
      `    } catch (e: Exception) {\n      Log.e(TAG, "Failed to send network request CDP event", e)\n    }\n`,
      `    } catch (_: Exception) {\n    }\n`,
      "remove ExpoNetworkInspector logging catch block",
    );
    next = catchResult.source;
    fileChanged = fileChanged || catchResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(viewDefinitionBuilderPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove ViewDefinitionBuilder Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const logResult = replaceOnce(
      next,
      `    Log.e("ExpoModulesCore", "Couldn't create view of type $viewClass", error)\n\n`,
      ``,
      "remove ViewDefinitionBuilder error logging",
    );
    next = logResult.source;
    fileChanged = fileChanged || logResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(expoModulesHelperPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n\n`,
      ``,
      "remove ExpoModulesHelper Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const catchResult = replaceOnce(
      next,
      `      } catch (e: Exception) {\n        Log.e("ExpoModulesHelper", "Couldn't get expo modules list.", e)\n        null\n      }\n`,
      `      } catch (_: Exception) {\n        null\n      }\n`,
      "remove ExpoModulesHelper error logging",
    );
    next = catchResult.source;
    fileChanged = fileChanged || catchResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

changed =
  patchFile(fileSystemLegacyPath, (source) => {
    let next = source;
    let fileChanged = false;

    const importResult = replaceOnce(
      next,
      `import android.util.Log\n`,
      ``,
      "remove FileSystemLegacyModule Log import",
    );
    next = importResult.source;
    fileChanged = fileChanged || importResult.changed;

    const traces = [
      {
        before: `        e.printStackTrace()\n`,
        after: ``,
        label: "remove FileSystemLegacyModule printStackTrace",
      },
      {
        before: `            Log.e(TAG, e.message.toString())\n`,
        after: ``,
        label: "remove FileSystemLegacyModule uploadAsync error log",
      },
      {
        before: `          Log.e(TAG, e.message.toString())\n`,
        after: ``,
        label: "remove FileSystemLegacyModule uploadTaskStartAsync error log",
      },
      {
        before: `              Log.e(TAG, e.message.toString())\n`,
        after: ``,
        label: "remove FileSystemLegacyModule downloadAsync error log",
      },
      {
        before: `      e.message?.let { Log.e(TAG, it) }\n`,
        after: ``,
        label: "remove FileSystemLegacyModule downloadResumableTask error log",
      },
    ];

    for (const trace of traces) {
      const result = replaceOnce(next, trace.before, trace.after, trace.label);
      next = result.source;
      fileChanged = fileChanged || result.changed;
    }

    const onDestroyResult = replaceOnce(
      next,
      `      } catch (e: IllegalStateException) {\n        Log.e(TAG, "The scope does not have a job in it")\n      }\n`,
      `      } catch (_: IllegalStateException) {\n      }\n`,
      "remove FileSystemLegacyModule onDestroy logging",
    );
    next = onDestroyResult.source;
    fileChanged = fileChanged || onDestroyResult.changed;

    return { source: next, changed: fileChanged };
  }) || changed;

if (changed) {
  console.log("Expo Android logging patches applied");
} else {
  console.log("Expo Android logging patches already applied");
}
