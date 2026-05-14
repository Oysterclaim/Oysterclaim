const fs = require("node:fs");
const path = require("node:path");

// IMPORTANT:
// The "bridge obfuscation" edits (renaming NativeUnimoduleProxy/keys) break Expo Go because Expo Go's
// native runtime exports the standard names. Only enable those edits when building your own dev/prod
// client that includes the corresponding native changes.
const OBFUSCATE_EXPO_BRIDGE = process.env.OBFUSCATE_EXPO_BRIDGE === '1';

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
    if (process.env.STRICT_ANDROID_PATCHES === '1') {
      throw new Error(`Could not find ${label}`);
    }
    console.warn(`Skipping patch segment: could not find ${label}`);
    return source;
  }

  return source.replace(searchValue, replaceValue);
}

const packageRoot = process.cwd();

let expoModulesCoreRoot;
try {
  expoModulesCoreRoot = path.dirname(
    require.resolve("expo-modules-core/package.json", { paths: [packageRoot] }),
  );
} catch {
  console.log("expo-modules-core not installed; skipping expo-modules-core Android patch");
  process.exit(0);
}

const nativeModulesProxyJavaPath = path.join(
  expoModulesCoreRoot,
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'adapters',
  'react',
  'NativeModulesProxy.java',
);
const reactExtensionsPath = path.join(
  expoModulesCoreRoot,
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'kotlin',
  'ReactExtensions.kt',
);
const nativeModulesProxyTsPath = path.join(
  expoModulesCoreRoot,
  'src',
  'NativeModulesProxy.native.ts',
);
const nativeViewManagerAdapterPath = path.join(
  expoModulesCoreRoot,
  'src',
  'NativeViewManagerAdapter.native.tsx',
);
const uuidv5Path = path.join(
  expoModulesCoreRoot,
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'kotlin',
  'uuidv5',
  'Uuidv5.kt',
);

const javaUpdated = OBFUSCATE_EXPO_BRIDGE
  ? patchFile(nativeModulesProxyJavaPath, (source) => {
  let next = source;
  const originalConstantsBlock = `  private final static String NAME = "NUP";
  private final static String VIEW_MANAGERS_METADATA_KEY = "v";
  private final static String MODULES_CONSTANTS_KEY = "c";
  private final static String EXPORTED_METHODS_KEY = "m";

  private final static String UNDEFINED_METHOD_ERROR = "EU";
`;
  const replacementConstantsBlock = `  private final static String A = "NUP";
  private final static String B = "v";
  private final static String C = "c";
  private final static String D = "m";

  private final static String E = "EU";
`;

  if (next.includes(originalConstantsBlock)) {
    next = replaceOnce(
      next,
      originalConstantsBlock,
      replacementConstantsBlock,
      'expo-modules-core NativeModulesProxy constants',
    );
  }

  if (next.includes(replacementConstantsBlock)) {
    next = replaceOnce(next, '    return NAME;\n', '    return A;\n', 'expo-modules-core NativeModulesProxy getName');
    next = replaceOnce(next, '    constants.put(MODULES_CONSTANTS_KEY, new HashMap<>());\n', '    constants.put(C, new HashMap<>());\n', 'expo-modules-core NativeModulesProxy constants.put modules');
    next = replaceOnce(next, '    constants.put(EXPORTED_METHODS_KEY, new HashMap<>());\n', '    constants.put(D, new HashMap<>());\n', 'expo-modules-core NativeModulesProxy constants.put methods');
    next = replaceOnce(next, '    constants.put(VIEW_MANAGERS_METADATA_KEY, mKotlinInteropModuleRegistry.viewManagersMetadata());\n', '    constants.put(B, mKotlinInteropModuleRegistry.viewManagersMetadata());\n', 'expo-modules-core NativeModulesProxy constants.put metadata');
    next = replaceOnce(next, '      UNDEFINED_METHOD_ERROR,\n', '      E,\n', 'expo-modules-core NativeModulesProxy undefined error');
  } else {
    console.warn('Skipping NativeModulesProxy Java bridge-key rewrite for unsupported source shape');
  }

  return next;
})
  : false;

const reactExtensionsUpdated = OBFUSCATE_EXPO_BRIDGE
  ? patchFile(reactExtensionsPath, (source) => {
  return replaceOnce(
    source,
    `    catalystInstance?.getNativeModule("NativeUnimoduleProxy") as? NativeModulesProxy
`,
    `    catalystInstance?.getNativeModule("NUP") as? NativeModulesProxy
`,
    'expo-modules-core ReactExtensions native module name',
  );
})
  : false;

const tsProxyUpdated = OBFUSCATE_EXPO_BRIDGE
  ? patchFile(nativeModulesProxyTsPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import { NativeModules } from 'react-native';
`,
    `import { NativeModules, Platform } from 'react-native';
`,
    'expo-modules-core NativeModulesProxy.native Platform import',
  );

  next = replaceOnce(
    next,
    `const LegacyNativeProxy = NativeModules?.NativeUnimoduleProxy;
// Fixes \`cannot find name 'global'.\` in tests
// @ts-ignore
const ExpoNativeProxy = global.expo?.modules?.NativeModulesProxy;

const modulesConstantsKey = 'modulesConstants';
const exportedMethodsKey = 'exportedMethods';
`,
    `const legacyNativeProxyName = Platform.OS === 'android' ? 'NUP' : 'NativeUnimoduleProxy';
const LegacyNativeProxy = NativeModules?.[legacyNativeProxyName];
// Fixes \`cannot find name 'global'.\` in tests
// @ts-ignore
const ExpoNativeProxy = global.expo?.modules?.NativeModulesProxy;

const modulesConstantsKey = Platform.OS === 'android' ? 'c' : 'modulesConstants';
const exportedMethodsKey = Platform.OS === 'android' ? 'm' : 'exportedMethods';
`,
    'expo-modules-core NativeModulesProxy.native bridge keys',
  );

  return next;
})
  : false;

const nativeViewManagerUpdated = OBFUSCATE_EXPO_BRIDGE
  ? patchFile(nativeViewManagerAdapterPath, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `import {
  findNodeHandle,
  type HostComponent,
  type NativeMethods,
  NativeModules,
} from 'react-native';
`,
    `import {
  findNodeHandle,
  type HostComponent,
  type NativeMethods,
  NativeModules,
  Platform,
} from 'react-native';
`,
    'expo-modules-core NativeViewManagerAdapter Platform import',
  );

  next = replaceOnce(
    next,
    `  const { viewManagersMetadata } = NativeModules.NativeUnimoduleProxy;

  const viewManagerConfig = viewManagersMetadata?.[moduleName];
`,
    `  const legacyNativeProxyName = Platform.OS === 'android' ? 'NUP' : 'NativeUnimoduleProxy';
  const viewManagersMetadataKey = Platform.OS === 'android' ? 'v' : 'viewManagersMetadata';
  const legacyProxy = NativeModules[legacyNativeProxyName] ?? {};
  const viewManagersMetadata = legacyProxy[viewManagersMetadataKey];

  const viewManagerConfig = viewManagersMetadata?.[moduleName];
`,
    'expo-modules-core NativeViewManagerAdapter bridge keys',
  );

  return next;
})
  : false;

const uuidv5Updated = fs.existsSync(uuidv5Path)
  ? patchFile(uuidv5Path, (source) => {
  let next = source;

  next = replaceOnce(
    next,
    `MessageDigest.getInstance("SHA-1")`,
    `MessageDigest.getInstance("SHA-256")`,
    'expo-modules-core uuidv5 digest algorithm',
  );

  return next;
})
  : false;

if (!javaUpdated && !reactExtensionsUpdated && !tsProxyUpdated && !nativeViewManagerUpdated && !uuidv5Updated) {
  console.log('expo-modules-core Android patch already applied');
} else {
  console.log('Patched expo-modules-core Android bridge strings');
}
