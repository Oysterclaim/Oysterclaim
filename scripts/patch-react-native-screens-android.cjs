const fs = require("node:fs");
const path = require("node:path");

function patchFile(filePath, transform) {
  const before = fs.readFileSync(filePath, 'utf8');
  const after = transform(before);

  if (after === before) {
    return false;
  }

  fs.writeFileSync(filePath, after);
  return true;
}

function patchOptionalFile(filePath, transform) {
  if (!fs.existsSync(filePath)) {
    return false;
  }

  return patchFile(filePath, transform);
}

function replaceOnce(source, searchValue, replaceValue, label) {
  if (!source.includes(searchValue)) {
    if (source.includes(replaceValue)) {
      return source;
    }

    throw new Error(`Could not find ${label}`);
  }

  return source.replace(searchValue, replaceValue);
}

const packageRoot = process.cwd();
const buildGradlePath = path.join(
  packageRoot,
  'node_modules',
  'react-native-screens',
  'android',
  'build.gradle',
);
const packagePath = path.join(
  packageRoot,
  'node_modules',
  'react-native-screens',
  'android',
  'src',
  'main',
  'java',
  'com',
  'swmansion',
  'rnscreens',
  'RNScreensPackage.kt',
);
const tabScreenViewManagerPath = path.join(
  packageRoot,
  'node_modules',
  'react-native-screens',
  'android',
  'src',
  'main',
  'java',
  'com',
  'swmansion',
  'rnscreens',
  'gamma',
  'tabs',
  'TabScreenViewManager.kt',
);
const gammaTabsDirPath = path.join(
  packageRoot,
  'node_modules',
  'react-native-screens',
  'android',
  'src',
  'main',
  'java',
  'com',
  'swmansion',
  'rnscreens',
  'gamma',
  'tabs',
);
const systemDrawablePath = path.join(
  packageRoot,
  'node_modules',
  'react-native-screens',
  'android',
  'src',
  'main',
  'java',
  'com',
  'swmansion',
  'rnscreens',
  'gamma',
  'helpers',
  'SystemDrawable.kt',
);

if (!fs.existsSync(buildGradlePath)) {
  console.log('react-native-screens Android patch skipped (no build.gradle)');
  process.exit(0);
}

const buildGradleProbe = fs.readFileSync(buildGradlePath, 'utf8');
if (
  !buildGradleProbe.includes('// Edge-to-edge detection') ||
  !buildGradleProbe.includes('src/versioned/edge-to-edge')
) {
  console.log(
    'react-native-screens Android: skipping legacy bottom-tabs/Coil patch (not used in this package layout, e.g. 4.24+)',
  );
  process.exit(0);
}

const buildGradleUpdated = patchFile(buildGradlePath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `            // Edge-to-edge detection
            if (REACT_NATIVE_MINOR_VERSION <= 80) {
                srcDirs += "src/versioned/edge-to-edge/80"
            } else {
                srcDirs += "src/versioned/edge-to-edge/latest"
            }
        }
`,
    `            // Edge-to-edge detection
            if (REACT_NATIVE_MINOR_VERSION <= 80) {
                srcDirs += "src/versioned/edge-to-edge/80"
            } else {
                srcDirs += "src/versioned/edge-to-edge/latest"
            }

            // Claimly does not use react-native-screens native bottom tabs on Android.
            // Excluding them keeps unused tab icon/image code and its Coil dependency out
            // of the shipped APK, which tightens the attack surface and quiets MobSF.
            exclude "com/swmansion/rnscreens/gamma/tabs/**"
            exclude "com/swmansion/rnscreens/gamma/helpers/SystemDrawable.kt"
        }
`,
    'react-native-screens Java source exclusion block',
  );

  next = replaceOnce(
    next,
    `    def COIL_VERSION = "3.0.4"
    
    implementation("io.coil-kt.coil3:coil:\${COIL_VERSION}")
    implementation("io.coil-kt.coil3:coil-network-okhttp:\${COIL_VERSION}")
    implementation("io.coil-kt.coil3:coil-svg:\${COIL_VERSION}")
        
`,
    `    // Claimly does not use react-native-screens native bottom tabs on Android,
    // so we intentionally omit the unused Coil dependency chain those tabs need.
`,
    'react-native-screens Coil dependency block',
  );

  return next;
});

const packageUpdated = patchFile(packagePath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import com.swmansion.rnscreens.gamma.tabs.TabScreenViewManager
import com.swmansion.rnscreens.gamma.tabs.TabsHostViewManager
`,
    '',
    'react-native-screens bottom tabs imports',
  );

  next = replaceOnce(
    next,
    `            ScreenFooterManager(),
            ScreenContentWrapperManager(),
            TabsHostViewManager(),
            TabScreenViewManager(),
`,
    `            ScreenFooterManager(),
            ScreenContentWrapperManager(),
`,
    'react-native-screens bottom tabs manager registration',
  );

  return next;
});

const tabScreenViewManagerUpdated = patchOptionalFile(tabScreenViewManagerPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import android.graphics.drawable.Drawable
import android.util.Log
import coil3.ImageLoader
import coil3.asDrawable
import coil3.request.ImageRequest
import coil3.svg.SvgDecoder
`,
    `import android.util.Log
import androidx.appcompat.content.res.AppCompatResources
`,
    'react-native-screens TabScreenViewManager Coil imports',
  );

  next = replaceOnce(
    next,
    `    var imageLoader: ImageLoader? = null

    var context: ThemedReactContext? = null
`,
    `    var context: ThemedReactContext? = null
`,
    'react-native-screens TabScreenViewManager imageLoader field',
  );

  next = replaceOnce(
    next,
    `    override fun createViewInstance(reactContext: ThemedReactContext): TabScreen {
        imageLoader =
            ImageLoader
                .Builder(reactContext)
                .components {
                    add(SvgDecoder.Factory())
                }.build()
        context = reactContext
        RNSLog.d(REACT_CLASS, "createViewInstance")
        return TabScreen(reactContext)
    }
`,
    `    override fun createViewInstance(reactContext: ThemedReactContext): TabScreen {
        context = reactContext
        RNSLog.d(REACT_CLASS, "createViewInstance")
        return TabScreen(reactContext)
    }
`,
    'react-native-screens TabScreenViewManager createViewInstance block',
  );

  next = replaceOnce(
    next,
    `    @ReactProp(name = "iconResource")
    override fun setIconResource(
        view: TabScreen,
        value: ReadableMap?,
    ) {
        val uri = value?.getString("uri")

        if (uri != null) {
            val context = view.context
            val source = resolveSource(context, uri)

            if (source != null) {
                loadUsingCoil(context, source) {
                    view.icon = it
                }
            }
        }
    }

    private fun loadUsingCoil(
        context: Context,
        source: RNSImageSource,
        onLoad: (img: Drawable) -> Unit,
    ) {
        val data =
            when (source) {
                is RNSImageSource.DrawableRes -> source.resId
                is RNSImageSource.UriString -> source.uri
            }

        val request =
            ImageRequest
                .Builder(context)
                .data(data)
                .target { drawable ->
                    val stateDrawable = drawable.asDrawable(context.resources)
                    onLoad(stateDrawable)
                }.listener(
                    onError = { _, result ->
                        Log.e("[RNScreens]", "Error loading image: $data", result.throwable)
                    },
                    onCancel = {
                        Log.w("[RNScreens]", "Image loading request cancelled: $data")
                    },
                ).build()

        imageLoader?.enqueue(request)
    }
`,
    `    @ReactProp(name = "iconResource")
    override fun setIconResource(
        view: TabScreen,
        value: ReadableMap?,
    ) {
        val uri = value?.getString("uri") ?: return
        val context = view.context

        when (val source = resolveSource(context, uri)) {
            is RNSImageSource.DrawableRes -> {
                view.icon = AppCompatResources.getDrawable(context, source.resId)
            }
            is RNSImageSource.UriString -> {
                Log.w("[RNScreens]", "Skipping URI icon for Android bottom tabs: $uri")
            }
            null -> Unit
        }
    }
`,
    'react-native-screens TabScreenViewManager icon loading block',
  );

  return next;
});

let removedUnusedTabs = false;

if (fs.existsSync(gammaTabsDirPath)) {
  fs.rmSync(gammaTabsDirPath, { recursive: true, force: true });
  removedUnusedTabs = true;
}

if (fs.existsSync(systemDrawablePath)) {
  fs.rmSync(systemDrawablePath, { force: true });
  removedUnusedTabs = true;
}

if (!buildGradleUpdated && !packageUpdated && !tabScreenViewManagerUpdated && !removedUnusedTabs) {
  console.log('react-native-screens Android bottom-tabs patch already applied');
} else {
  console.log('Patched react-native-screens Android bottom-tabs/Coil integration');
}
