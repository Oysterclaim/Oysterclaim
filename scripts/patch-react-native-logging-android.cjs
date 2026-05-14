const fs = require("node:fs");
const path = require("node:path");

function replaceOnce(source, before, after, label) {
  if (source.includes(after) && !source.includes(before)) {
    return { source, changed: false };
  }

  if (!source.includes(before)) {
    throw new Error(`React Native logging patch target not found: ${label}`);
  }

  return {
    source: source.replace(before, after),
    changed: true,
  };
}

const rnLogPath = path.join(
  __dirname,
  "..",
  "node_modules",
  "react-native",
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "util",
  "RNLog.kt",
);

if (!fs.existsSync(rnLogPath)) {
  console.log("React Native logging patch target not found, skipping:", path.relative(path.join(__dirname, ".."), rnLogPath));
  process.exit(0);
}

let next = fs.readFileSync(rnLogPath, "utf8");
let changed = false;

const importResult = replaceOnce(
  next,
  `import android.util.Log\n`,
  ``,
  "remove RNLog Log import",
);
next = importResult.source;
changed = changed || importResult.changed;

const flogImportResult = replaceOnce(
  next,
  `import com.facebook.common.logging.FLog\n`,
  ``,
  "remove RNLog FLog import",
);
next = flogImportResult.source;
changed = changed || flogImportResult.changed;

const constantsResult = replaceOnce(
  next,
  `  public const val MINIMUM_LEVEL_FOR_UI: Int = Log.WARN\n  public const val LOG: Int = Log.VERBOSE\n  public const val TRACE: Int = Log.DEBUG\n  public const val ADVICE: Int = Log.INFO\n  public const val WARN: Int = Log.WARN\n  public const val ERROR: Int = Log.ERROR\n`,
  `  public const val MINIMUM_LEVEL_FOR_UI: Int = 5\n  public const val LOG: Int = 2\n  public const val TRACE: Int = 3\n  public const val ADVICE: Int = 4\n  public const val WARN: Int = 5\n  public const val ERROR: Int = 6\n`,
  "replace RNLog Log constants",
);
next = constantsResult.source;
changed = changed || constantsResult.changed;

const replacements = [
  {
    before: `  public fun l(message: String) {\n    FLog.i(ReactConstants.TAG, message)\n  }\n`,
    after: `  public fun l(message: String) {\n  }\n`,
    label: "remove RNLog info logging",
  },
  {
    before: `  public fun t(message: String) {\n    FLog.i(ReactConstants.TAG, message)\n  }\n`,
    after: `  public fun t(message: String) {\n  }\n`,
    label: "remove RNLog trace logging",
  },
  {
    before: `  public fun a(message: String) {\n    FLog.w(ReactConstants.TAG, "(ADVICE)$message")\n  }\n`,
    after: `  public fun a(message: String) {\n  }\n`,
    label: "remove RNLog advice logging",
  },
  {
    before: `  public fun w(context: ReactContext?, message: String) {\n    logInternal(context, message, WARN)\n    FLog.w(ReactConstants.TAG, message)\n  }\n`,
    after: `  public fun w(context: ReactContext?, message: String) {\n    logInternal(context, message, WARN)\n  }\n`,
    label: "remove RNLog warning forwarding",
  },
  {
    before: `  public fun e(context: ReactContext?, message: String) {\n    logInternal(context, message, ERROR)\n    FLog.e(ReactConstants.TAG, message)\n  }\n`,
    after: `  public fun e(context: ReactContext?, message: String) {\n    logInternal(context, message, ERROR)\n  }\n`,
    label: "remove RNLog error forwarding",
  },
  {
    before: `  public fun e(message: String) {\n    FLog.e(ReactConstants.TAG, message)\n  }\n`,
    after: `  public fun e(message: String) {\n  }\n`,
    label: "remove RNLog error logging",
  },
];

for (const replacement of replacements) {
  const result = replaceOnce(next, replacement.before, replacement.after, replacement.label);
  next = result.source;
  changed = changed || result.changed;
}

if (changed) {
  fs.writeFileSync(rnLogPath, next, "utf8");
  console.log("React Native logging patch applied");
} else {
  console.log("React Native logging patch already applied");
}
