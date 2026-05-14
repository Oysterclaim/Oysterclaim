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
const modulePath = path.join(
  packageRoot,
  'node_modules',
  'expo-web-browser',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'webbrowser',
  'WebBrowserModule.kt',
);
const optionsPath = path.join(
  packageRoot,
  'node_modules',
  'expo-web-browser',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'webbrowser',
  'WebBrowserOptions.kt',
);
const runtimeSourcePath = path.join(
  packageRoot,
  'node_modules',
  'expo-web-browser',
  'src',
  'WebBrowser.ts',
);
const runtimeBuildPath = path.join(
  packageRoot,
  'node_modules',
  'expo-web-browser',
  'build',
  'WebBrowser.js',
);

const moduleUpdated = patchFile(modulePath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.TextUtils
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.os.bundleOf
import expo.modules.core.utilities.ifNull
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import androidx.core.net.toUri
`,
    `import android.content.Intent
import android.text.TextUtils
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri
import androidx.core.os.bundleOf
import expo.modules.core.utilities.ifNull
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
`,
    'expo-web-browser Android imports',
  );

  next = replaceOnce(
    next,
    `private const val SERVICE_PACKAGE_KEY = "servicePackage"
private const val BROWSER_PACKAGES_KEY = "browserPackages"
private const val SERVICE_PACKAGES_KEY = "servicePackages"
private const val PREFERRED_BROWSER_PACKAGE = "preferredBrowserPackage"
private const val DEFAULT_BROWSER_PACKAGE = "defaultBrowserPackage"

private const val MODULE_NAME = "ExpoWebBrowser"
`,
    `private const val MODULE_NAME = "ExpoWebBrowser"
`,
    'expo-web-browser Android helper constants',
  );

  next = replaceOnce(
    next,
    `    AsyncFunction("warmUpAsync") { packageName: String? ->
      val resolvedPackageName = givenOrPreferredPackageName(packageName)
      connectionHelper.warmUp(resolvedPackageName)
      return@AsyncFunction bundleOf(
        SERVICE_PACKAGE_KEY to resolvedPackageName
      )
    }

    AsyncFunction("coolDownAsync") { packageName: String? ->
      val resolvedPackageName = givenOrPreferredPackageName(packageName)
      val result = if (connectionHelper.coolDown(resolvedPackageName)) {
        bundleOf(
          SERVICE_PACKAGE_KEY to resolvedPackageName
        )
      } else {
        Bundle()
      }
      return@AsyncFunction result
    }

    AsyncFunction("mayInitWithUrlAsync") { url: String, packageName: String? ->
      val resolvedPackageName = givenOrPreferredPackageName(packageName)
      connectionHelper.mayInitWithUrl(resolvedPackageName, Uri.parse(url))
      return@AsyncFunction bundleOf(
        SERVICE_PACKAGE_KEY to resolvedPackageName
      )
    }

    // throws CurrentActivityNotFoundException
    AsyncFunction<Bundle>("getCustomTabsSupportingBrowsersAsync") {
      val activities = customTabsResolver.customTabsResolvingActivities
      val services = customTabsResolver.customTabsResolvingServices
      val preferredPackage = customTabsResolver.getPreferredCustomTabsResolvingActivity(activities)
      val defaultPackage = customTabsResolver.defaultCustomTabsResolvingActivity

      // It might happen, that default activity does not support Chrome Tabs. Then it will be ResolvingActivity and we don't want to return it as a result.
      val defaultCustomTabsPackage: String? = defaultPackage.takeIf { activities.contains(it) }

      return@AsyncFunction Bundle().apply {
        putStringArrayList(BROWSER_PACKAGES_KEY, activities)
        putStringArrayList(SERVICE_PACKAGES_KEY, services)
        putString(PREFERRED_BROWSER_PACKAGE, preferredPackage)
        putString(DEFAULT_BROWSER_PACKAGE, defaultCustomTabsPackage)
      }
    }

`,
    '',
    'expo-web-browser unused Android custom tabs helpers',
  );

  return next;
});

const optionsUpdated = patchFile(optionsPath, (source) => {
  const replacement = `package expo.modules.webbrowser

import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

internal data class OpenBrowserOptions(
  @Field(key = "tc") var a: Int? = null,
  @Field(key = "sc") var b: Int? = null,
  @Field(key = "bp") var c: String? = null,
  @Field(key = "st") var d: Boolean = false,
  @Field(key = "sd") var e: Boolean = false,
  @Field(key = "bh") var f: Boolean = false,
  @Field(key = "sr") var g: Boolean = false,
  @Field(key = "ct") var h: Boolean = true
) : Record
`;

  if (source === replacement) {
    return source;
  }

  return replacement;
});

function patchRuntimeProcessOptions(source) {
  return replaceOnce(
    source,
    `function _processOptions(options) {
    return {
        ...options,
        controlsColor: processColor(options.controlsColor),
        toolbarColor: processColor(options.toolbarColor),
        secondaryToolbarColor: processColor(options.secondaryToolbarColor),
    };
}
`,
    `function _processOptions(options) {
    const controlsColor = processColor(options.controlsColor);
    if (Platform.OS !== 'android') {
        return {
            ...options,
            controlsColor,
            toolbarColor: processColor(options.toolbarColor),
            secondaryToolbarColor: processColor(options.secondaryToolbarColor),
        };
    }
    return {
        tc: processColor(options.toolbarColor),
        sc: processColor(options.secondaryToolbarColor),
        bp: options.browserPackage,
        st: options.showTitle,
        sd: options.enableDefaultShareMenuItem,
        bh: options.enableBarCollapsing,
        sr: options.showInRecents,
        ct: options.createTask,
        controlsColor,
    };
}
`,
    'expo-web-browser build _processOptions',
  );
}

function patchRuntimeSourceOptions(source) {
  return replaceOnce(
    source,
    `function _processOptions(options: WebBrowserOpenOptions) {
  return {
    ...options,
    controlsColor: processColor(options.controlsColor),
    toolbarColor: processColor(options.toolbarColor),
    secondaryToolbarColor: processColor(options.secondaryToolbarColor),
  };
}
`,
    `function _processOptions(options: WebBrowserOpenOptions) {
  const controlsColor = processColor(options.controlsColor);
  if (Platform.OS !== 'android') {
    return {
      ...options,
      controlsColor,
      toolbarColor: processColor(options.toolbarColor),
      secondaryToolbarColor: processColor(options.secondaryToolbarColor),
    };
  }
  return {
    tc: processColor(options.toolbarColor),
    sc: processColor(options.secondaryToolbarColor),
    bp: options.browserPackage,
    st: options.showTitle,
    sd: options.enableDefaultShareMenuItem,
    bh: options.enableBarCollapsing,
    sr: options.showInRecents,
    ct: options.createTask,
    controlsColor,
  };
}
`,
    'expo-web-browser source _processOptions',
  );
}

const runtimeSourceUpdated = patchFile(runtimeSourcePath, patchRuntimeSourceOptions);
const runtimeBuildUpdated = patchFile(runtimeBuildPath, patchRuntimeProcessOptions);

const moduleUsageUpdated = patchFile(modulePath, (source) => {
  let next = source;

  next = replaceOnce(next, '    val color = options.toolbarColor', '    val color = options.a', 'expo-web-browser toolbarColor access');
  next = replaceOnce(next, '    val secondaryColor = options.secondaryToolbarColor', '    val secondaryColor = options.b', 'expo-web-browser secondaryToolbarColor access');
  next = replaceOnce(next, '    builder.setShowTitle(options.showTitle)', '    builder.setShowTitle(options.d)', 'expo-web-browser showTitle access');
  next = replaceOnce(next, '    if (options.enableDefaultShareMenuItem) {', '    if (options.e) {', 'expo-web-browser share menu access');
  next = replaceOnce(next, '      intent.putExtra(CustomTabsIntent.EXTRA_ENABLE_URLBAR_HIDING, options.enableBarCollapsing)', '      intent.putExtra(CustomTabsIntent.EXTRA_ENABLE_URLBAR_HIDING, options.f)', 'expo-web-browser bar collapsing access');
  next = replaceOnce(next, '      val packageName = options.browserPackage', '      val packageName = options.c', 'expo-web-browser browserPackage access');
  next = replaceOnce(next, '      if (options.shouldCreateTask) {', '      if (options.h) {', 'expo-web-browser createTask access');
  next = replaceOnce(next, '        if (!options.showInRecents) {', '        if (!options.g) {', 'expo-web-browser showInRecents access');

  return next;
});

if (
  !moduleUpdated &&
  !optionsUpdated &&
  !runtimeSourceUpdated &&
  !runtimeBuildUpdated &&
  !moduleUsageUpdated
) {
  console.log('expo-web-browser Android patch already applied');
} else {
  console.log('Patched expo-web-browser Android strings/options surface');
}
