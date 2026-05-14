const fs = require("node:fs");
const path = require("node:path");

const packageRoot = path.join(
  __dirname,
  "..",
  "node_modules",
  "@react-native-async-storage",
  "async-storage",
);

const targets = [
  { path: path.join(packageRoot, "src", "AsyncStorage.ts"), kind: "esm" },
  { path: path.join(packageRoot, "lib", "commonjs", "AsyncStorage.js"), kind: "cjs" },
  { path: path.join(packageRoot, "lib", "module", "AsyncStorage.js"), kind: "esm" },
];

function buildPatchedSource(kind) {
  const header = `/**
 * Patched by Oyster to back AsyncStorage-compatible calls with MMKV on native
 * while preserving localStorage behavior on web.
 */
`;

  const shared = `
const { Platform } = require("react-native");

const merge = mergeOptions.bind({
  concatArrays: true,
  ignoreUndefined: true,
});

const memoryFallback = new Map();

function getLocalStorage() {
  if (Platform.OS !== "web") return null;
  if (typeof window === "undefined" || !window.localStorage) return null;
  return window.localStorage;
}

function createNativeStorage() {
  if (Platform.OS === "web") return null;
  try {
    const { MMKV } = require("react-native-mmkv");
    return new MMKV({ id: "claimly-mmkv" });
  } catch {
    return null;
  }
}

const nativeStorage = createNativeStorage();

function getString(key) {
  const localStorage = getLocalStorage();
  if (localStorage) return localStorage.getItem(key);
  if (nativeStorage) {
    const value = nativeStorage.getString(key);
    return value == null ? null : value;
  }
  return memoryFallback.has(key) ? memoryFallback.get(key) : null;
}

function setString(key, value) {
  const localStorage = getLocalStorage();
  if (localStorage) {
    localStorage.setItem(key, value);
    return;
  }
  if (nativeStorage) {
    nativeStorage.set(key, value);
    return;
  }
  memoryFallback.set(key, value);
}

function removeKey(key) {
  const localStorage = getLocalStorage();
  if (localStorage) {
    localStorage.removeItem(key);
    return;
  }
  if (nativeStorage) {
    nativeStorage.delete(key);
    return;
  }
  memoryFallback.delete(key);
}

function getAllKeysSync() {
  const localStorage = getLocalStorage();
  if (localStorage) {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key) keys.push(key);
    }
    return keys;
  }
  if (nativeStorage) return nativeStorage.getAllKeys();
  return Array.from(memoryFallback.keys());
}

function clearAllSync() {
  const localStorage = getLocalStorage();
  if (localStorage) {
    localStorage.clear();
    return;
  }
  if (nativeStorage) {
    nativeStorage.clearAll();
    return;
  }
  memoryFallback.clear();
}

function mergeValue(key, value) {
  const oldValue = getString(key);
  if (oldValue) {
    const oldObject = JSON.parse(oldValue);
    const newObject = JSON.parse(value);
    setString(key, JSON.stringify(merge(oldObject, newObject)));
    return;
  }
  setString(key, value);
}

function createPromise(getValue, callback) {
  return new Promise((resolve, reject) => {
    try {
      const value = getValue();
      if (callback) callback(null, value);
      resolve(value);
    } catch (err) {
      if (callback) callback(err);
      reject(err);
    }
  });
}

function createPromiseAll(promises, callback, processResult) {
  return Promise.all(promises).then(
    (result) => {
      const value = processResult ? processResult(result) : null;
      if (callback) callback(null, value);
      return Promise.resolve(value);
    },
    (errors) => {
      if (callback) callback(errors);
      return Promise.reject(errors);
    },
  );
}

const AsyncStorage = {
  getItem: (key, callback) => createPromise(() => getString(key), callback),
  setItem: (key, value, callback) => createPromise(() => setString(key, value), callback),
  removeItem: (key, callback) => createPromise(() => removeKey(key), callback),
  mergeItem: (key, value, callback) => createPromise(() => mergeValue(key, value), callback),
  clear: (callback) => createPromise(() => clearAllSync(), callback),
  getAllKeys: (callback) => createPromise(() => getAllKeysSync(), callback),
  flushGetRequests: () => undefined,
  multiGet: (keys, callback) => {
    const promises = keys.map((key) => AsyncStorage.getItem(key));
    return createPromiseAll(promises, callback, (result) => result.map((value, index) => [keys[index], value]));
  },
  multiSet: (keyValuePairs, callback) => {
    const promises = keyValuePairs.map((item) => AsyncStorage.setItem(item[0], item[1]));
    return createPromiseAll(promises, callback);
  },
  multiRemove: (keys, callback) => {
    const promises = keys.map((key) => AsyncStorage.removeItem(key));
    return createPromiseAll(promises, callback);
  },
  multiMerge: (keyValuePairs, callback) => {
    const promises = keyValuePairs.map((item) => AsyncStorage.mergeItem(item[0], item[1]));
    return createPromiseAll(promises, callback);
  },
};
`;

  if (kind === "cjs") {
    return `${header}
var _mergeOptions = _interopRequireDefault(require("merge-options"));
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
const mergeOptions = _mergeOptions.default;
${shared}
module.exports = AsyncStorage;
module.exports.default = AsyncStorage;
`;
  }

  return `${header}
import mergeOptions from "merge-options";
${shared}
export default AsyncStorage;
`;
}

if (!fs.existsSync(packageRoot)) {
  console.log("AsyncStorage package not found, skipping MMKV patch");
  process.exit(0);
}

for (const target of targets) {
  if (!fs.existsSync(target.path)) {
    console.log("AsyncStorage patch target not found, skipping:", path.relative(packageRoot, target.path));
    continue;
  }
  fs.writeFileSync(target.path, buildPatchedSource(target.kind), "utf8");
}

console.log("AsyncStorage MMKV patch applied");
