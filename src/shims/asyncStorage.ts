import { Platform } from "react-native";
import { createMMKV } from "react-native-mmkv";

type KeyValuePair = readonly [string, string | null];

// Keep the same MMKV id as `scripts/patch-async-storage-to-mmkv.cjs` so existing installs keep their data.
const mmkv = createMMKV({ id: "claimly-mmkv" });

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
  mmkv.clearAll();
}

async function getAllKeys(): Promise<string[]> {
  const ls = getLocalStorage();
  if (ls) return Object.keys(ls);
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

