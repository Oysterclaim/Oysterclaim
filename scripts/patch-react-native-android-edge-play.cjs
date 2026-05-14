/**
 * Google Play (edge-to-edge / Android 15) pre-launch report flags deprecated uses of:
 *   Window.getStatusBarColor, setStatusBarColor, setNavigationBarColor,
 *   LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES, LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
 * from React Native's StatusBarModule + WindowUtil (see stack: StatusBarModule, WindowUtilKt).
 *
 * This postinstall patch gates those call sites on API < 35 so they are not executed on Android 15+.
 * Idempotent: safe to run after every npm install.
 */
const fs = require("node:fs");
const path = require("node:path");

function patchFile(filePath, transform) {
  const before = fs.readFileSync(filePath, "utf8");
  const after = transform(before);
  if (after === before) return false;
  fs.writeFileSync(filePath, after);
  return true;
}

function replaceOnce(source, searchValue, replaceValue, label) {
  if (!source.includes(searchValue)) {
    throw new Error(`patch-react-native-android-edge-play: missing ${label}`);
  }
  return source.replace(searchValue, replaceValue);
}

const root = process.cwd();
const statusBarPath = path.join(
  root,
  "node_modules",
  "react-native",
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "modules",
  "statusbar",
  "StatusBarModule.kt",
);
const windowUtilPath = path.join(
  root,
  "node_modules",
  "react-native",
  "ReactAndroid",
  "src",
  "main",
  "java",
  "com",
  "facebook",
  "react",
  "views",
  "view",
  "WindowUtil.kt",
);

const MARK_STATUS = "Avoid deprecated Window.statusBarColor reads on API 35+";
const MARK_WINDOW = "Avoid deprecated bar color + cutout mode APIs on API 35+";

const statusBarBefore = `  @Suppress("DEPRECATION")
  override fun getTypedExportedConstants(): Map<String, Any> {
    val currentActivity = reactApplicationContext.currentActivity
    val statusBarColor =
        currentActivity?.window?.statusBarColor?.let { color ->
          String.format("#%06X", 0xFFFFFF and color)
        } ?: "black"
    return mapOf(
        HEIGHT_KEY to PixelUtil.toDIPFromPixel(getStatusBarHeightPx(currentActivity).toFloat()),
        DEFAULT_BACKGROUND_COLOR_KEY to statusBarColor,
    )
  }`;

const statusBarAfter = `  @Suppress("DEPRECATION")
  override fun getTypedExportedConstants(): Map<String, Any> {
    val currentActivity = reactApplicationContext.currentActivity
    // ${MARK_STATUS} (Play edge-to-edge audit).
    val statusBarColor =
        if (isEdgeToEdgeFeatureFlagOn || Build.VERSION.SDK_INT >= 35) {
          "#00000000"
        } else {
          currentActivity?.window?.statusBarColor?.let { color ->
            String.format("#%06X", 0xFFFFFF and color)
          } ?: "black"
        }
    return mapOf(
        HEIGHT_KEY to PixelUtil.toDIPFromPixel(getStatusBarHeightPx(currentActivity).toFloat()),
        DEFAULT_BACKGROUND_COLOR_KEY to statusBarColor,
    )
  }`;

const hideBefore = `  } else {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      // Ensure the content extends into the cutout area
      attributes.layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      setDecorFitsSystemWindows(false)
    }
    addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
    clearFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN)
  }`;

const hideAfter = `  } else {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      if (Build.VERSION.SDK_INT < 35) {
        attributes.layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
      setDecorFitsSystemWindows(false)
    }
    addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
    clearFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN)
  }`;

const showBefore = `  } else {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      attributes.layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
      setDecorFitsSystemWindows(true)
    }
    addFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN)
    clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
  }`;

const showAfter = `  } else {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      if (Build.VERSION.SDK_INT < 35) {
        attributes.layoutInDisplayCutoutMode =
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
      }
      setDecorFitsSystemWindows(true)
    }
    addFlags(WindowManager.LayoutParams.FLAG_FORCE_NOT_FULLSCREEN)
    clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
  }`;

const enableE2EBefore = `@Suppress("DEPRECATION")
internal fun Window.enableEdgeToEdge() {
  WindowCompat.setDecorFitsSystemWindows(this, false)

  val isDarkMode = UiModeUtils.isDarkMode(context)

  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
    isStatusBarContrastEnforced = false
    isNavigationBarContrastEnforced = true
  }

  statusBarColor = Color.TRANSPARENT
  navigationBarColor =
      when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> Color.TRANSPARENT
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !isDarkMode -> LightNavigationBarColor
        else -> DarkNavigationBarColor
      }

  WindowInsetsControllerCompat(this, decorView).run {
    isAppearanceLightNavigationBars = !isDarkMode
  }

  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
    attributes.layoutInDisplayCutoutMode =
        when {
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
              WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
          else -> WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
  }
}`;

const enableE2EAfter = `@Suppress("DEPRECATION")
internal fun Window.enableEdgeToEdge() {
  WindowCompat.setDecorFitsSystemWindows(this, false)

  val isDarkMode = UiModeUtils.isDarkMode(context)

  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
    isStatusBarContrastEnforced = false
    isNavigationBarContrastEnforced = true
  }

  // ${MARK_WINDOW} (Play edge-to-edge audit).
  if (Build.VERSION.SDK_INT < 35) {
    statusBarColor = Color.TRANSPARENT
    navigationBarColor =
        when {
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> Color.TRANSPARENT
          Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !isDarkMode -> LightNavigationBarColor
          else -> DarkNavigationBarColor
        }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      attributes.layoutInDisplayCutoutMode =
          when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            else -> WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
          }
    }
  }

  WindowInsetsControllerCompat(this, decorView).run {
    isAppearanceLightNavigationBars = !isDarkMode
  }
}`;

function main() {
  if (!fs.existsSync(statusBarPath) || !fs.existsSync(windowUtilPath)) {
    console.warn("[patch-react-native-android-edge-play] react-native sources not found; skip.");
    return;
  }

  let changed = false;

  const statusSrc = fs.readFileSync(statusBarPath, "utf8");
  if (statusSrc.includes(MARK_STATUS)) {
    // already patched
  } else {
    changed =
      patchFile(statusBarPath, (s) => replaceOnce(s, statusBarBefore, statusBarAfter, "StatusBarModule")) ||
      changed;
  }

  const winSrc = fs.readFileSync(windowUtilPath, "utf8");
  if (winSrc.includes(MARK_WINDOW)) {
    // already patched
  } else {
    changed =
      patchFile(windowUtilPath, (s) => {
        let o = replaceOnce(s, hideBefore, hideAfter, "statusBarHide");
        o = replaceOnce(o, showBefore, showAfter, "statusBarShow");
        o = replaceOnce(o, enableE2EBefore, enableE2EAfter, "enableEdgeToEdge");
        return o;
      }) || changed;
  }

  if (changed) {
    console.log("[patch-react-native-android-edge-play] applied.");
  }
}

main();
