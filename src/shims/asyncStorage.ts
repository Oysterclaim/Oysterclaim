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

    const { createMMKV } = require("react-native-mmkv") as {
      createMMKV?: (opts: { id: string }) => MMKVLike;
    };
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

const memoryFallback = new Map<string, string>();

function memoryFallbackStorage(): AsyncStorageFallbackLike {
  return {
    getItem: async (key) => memoryFallback.get(String(key ?? "")) ?? null,
    setItem: async (key, value) => {
      memoryFallback.set(String(key ?? ""), String(value ?? ""));
    },
    removeItem: async (key) => {
      memoryFallback.delete(String(key ?? ""));
    },
    multiGet: async (keys) => {
      const out: KeyValuePair[] = [];
      for (const key of Array.isArray(keys) ? keys : []) {
        const k = String(key ?? "");
        out.push([k, memoryFallback.get(k) ?? null] as const);
      }
      return out;
    },
    multiSet: async (pairs) => {
      for (const pair of Array.isArray(pairs) ? pairs : []) {
        memoryFallback.set(String(pair?.[0] ?? ""), String(pair?.[1] ?? ""));
      }
    },
    multiRemove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : []) {
        memoryFallback.delete(String(key ?? ""));
      }
    },
    clear: async () => {
      memoryFallback.clear();
    },
    getAllKeys: async () => [...memoryFallback.keys()],
  };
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
  if (!mmkv) return await memoryFallbackStorage().getItem(k);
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
    await memoryFallbackStorage().setItem(k, v);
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
    await memoryFallbackStorage().removeItem(k);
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
    await memoryFallbackStorage().clear();
    return;
  }
  mmkv.clearAll();
}

async function getAllKeys(): Promise<string[]> {
  const ls = getLocalStorage();
  if (ls) return Object.keys(ls);
  if (!mmkv) return await memoryFallbackStorage().getAllKeys();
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
