import { Platform } from "react-native";

type KeyValuePair = readonly [string, string | null];

type MMKVLike = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
  clearAll: () => void;
  getAllKeys: () => string[];
};

function maybeCreateMmkv(): MMKVLike | null {
  if (Platform.OS === "web") return null;
  try {
    // Expo Go doesn't include native NitroModules/MMKV, so importing it crashes.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createMMKV } = require("react-native-mmkv") as { createMMKV?: (opts: { id: string }) => MMKVLike };
    if (typeof createMMKV !== "function") return null;
    // Keep the same MMKV id as `scripts/patch-async-storage-to-mmkv.cjs` so existing installs keep their data.
    return createMMKV({ id: "claimly-mmkv" });
  } catch {
    return null;
  }
}

const mmkv = maybeCreateMmkv();

type AsyncStorageFallbackLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  multiGet: (keys: readonly string[]) => Promise<KeyValuePair[]>;
  multiSet: (pairs: readonly (readonly [string, string])[]) => Promise<void>;
  multiRemove: (keys: readonly string[]) => Promise<void>;
  clear: () => Promise<void>;
  getAllKeys: () => Promise<string[]>;
};

let asyncStorageFallbackRef: AsyncStorageFallbackLike | null = null;

function getAsyncStorageFallback(): AsyncStorageFallbackLike {
  if (asyncStorageFallbackRef) return asyncStorageFallbackRef;
  // IMPORTANT: Metro is configured to redirect ALL package imports of
  // `@react-native-async-storage/async-storage` to this shim. To avoid an import loop, we
  // require the package by file path.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("../../node_modules/@react-native-async-storage/async-storage/lib/commonjs/index.js") as {
    default?: AsyncStorageFallbackLike;
  };
  asyncStorageFallbackRef = mod.default ?? (mod as unknown as AsyncStorageFallbackLike);
  return asyncStorageFallbackRef;
}

function canUseLocalStorage(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && !!window.localStorage;
}

function getLocalStorage(): Storage | null {
  if (!canUseLocalStorage()) return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function getItem(key: string): Promise<string | null> {
  const k = String(key ?? "");
  if (!k) return null;
  const ls = getLocalStorage();
  if (ls) return ls.getItem(k);
  if (!mmkv) return await getAsyncStorageFallback().getItem(k);
  const value = mmkv.getString(k);
  return value == null ? null : value;
}

async function setItem(key: string, value: string): Promise<void> {
  const k = String(key ?? "");
  if (!k) return;
  const v = String(value ?? "");
  const ls = getLocalStorage();
  if (ls) {
    ls.setItem(k, v);
    return;
  }
  if (!mmkv) {
    await getAsyncStorageFallback().setItem(k, v);
    return;
  }
  mmkv.set(k, v);
}

async function removeItem(key: string): Promise<void> {
  const k = String(key ?? "");
  if (!k) return;
  const ls = getLocalStorage();
  if (ls) {
    ls.removeItem(k);
    return;
  }
  if (!mmkv) {
    await getAsyncStorageFallback().removeItem(k);
    return;
  }
  mmkv.remove(k);
}

async function multiGet(keys: readonly string[]): Promise<KeyValuePair[]> {
  const out: KeyValuePair[] = [];
  for (const key of Array.isArray(keys) ? keys : []) {
    out.push([String(key ?? ""), await getItem(String(key ?? ""))] as const);
  }
  return out;
}

async function multiSet(pairs: readonly (readonly [string, string])[]): Promise<void> {
  for (const pair of Array.isArray(pairs) ? pairs : []) {
    const key = String(pair?.[0] ?? "");
    const value = String(pair?.[1] ?? "");
    await setItem(key, value);
  }
}

async function multiRemove(keys: readonly string[]): Promise<void> {
  for (const key of Array.isArray(keys) ? keys : []) {
    await removeItem(String(key ?? ""));
  }
}

async function clear(): Promise<void> {
  const ls = getLocalStorage();
  if (ls) {
    ls.clear();
    return;
  }
  if (!mmkv) {
    await getAsyncStorageFallback().clear();
    return;
  }
  mmkv.clearAll();
}

async function getAllKeys(): Promise<string[]> {
  const ls = getLocalStorage();
  if (ls) return Object.keys(ls);
  if (!mmkv) return await getAsyncStorageFallback().getAllKeys();
  return mmkv.getAllKeys();
}

const AsyncStorage = {
  getItem,
  setItem,
  removeItem,
  multiGet,
  multiSet,
  multiRemove,
  clear,
  getAllKeys,
};

export default AsyncStorage;

