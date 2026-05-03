import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { SECURE_STORE_OPTIONS } from "./secureStoreOptions";

const SECURE_CHUNK_SIZE = 1800;
const CHUNK_COUNT_SUFFIX = "__secure_chunk_count";
const CHUNK_KEY_PREFIX = "__secure_chunk_";

function canUseBrowserStorage(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && !!window.localStorage;
}

function readBrowserStorage(key: string): string | null {
  if (!canUseBrowserStorage()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeBrowserStorage(key: string, value: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Best effort only.
  }
}

function removeBrowserStorage(key: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Best effort only.
  }
}

function getChunkCountKey(key: string): string {
  return `${key}${CHUNK_COUNT_SUFFIX}`;
}

function getChunkKey(key: string, index: number): string {
  return `${key}${CHUNK_KEY_PREFIX}${index}`;
}

async function readChunkCount(key: string): Promise<number> {
  try {
    const raw = await SecureStore.getItemAsync(getChunkCountKey(key), SECURE_STORE_OPTIONS);
    const parsed = Number.parseInt(String(raw ?? ""), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

async function readNativeSecureValue(key: string): Promise<string | null> {
  const chunkCount = await readChunkCount(key);
  if (chunkCount > 0) {
    let combined = "";
    for (let index = 0; index < chunkCount; index += 1) {
      try {
        const chunk = await SecureStore.getItemAsync(getChunkKey(key, index), SECURE_STORE_OPTIONS);
        if (chunk == null) return null;
        combined += chunk;
      } catch {
        return null;
      }
    }
    return combined;
  }

  try {
    return await SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    return null;
  }
}

async function removeNativeSecureValue(key: string): Promise<void> {
  const chunkCount = await readChunkCount(key);
  for (let index = 0; index < chunkCount; index += 1) {
    try {
      await SecureStore.deleteItemAsync(getChunkKey(key, index), SECURE_STORE_OPTIONS);
    } catch {
      // Best effort cleanup only.
    }
  }

  try {
    await SecureStore.deleteItemAsync(getChunkCountKey(key), SECURE_STORE_OPTIONS);
  } catch {
    // Best effort cleanup only.
  }

  try {
    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    // Best effort cleanup only.
  }
}

async function writeNativeSecureValue(key: string, value: string): Promise<void> {
  await removeNativeSecureValue(key);

  if (value.length <= SECURE_CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
    return;
  }

  const chunkCount = Math.ceil(value.length / SECURE_CHUNK_SIZE);
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * SECURE_CHUNK_SIZE;
    const chunk = value.slice(start, start + SECURE_CHUNK_SIZE);
    await SecureStore.setItemAsync(getChunkKey(key, index), chunk, SECURE_STORE_OPTIONS);
  }
  await SecureStore.setItemAsync(getChunkCountKey(key), String(chunkCount), SECURE_STORE_OPTIONS);
}

export async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") return readBrowserStorage(key);

  const secureValue = await readNativeSecureValue(key);
  if (secureValue != null) return secureValue;

  const legacyValue = await AsyncStorage.getItem(key);
  if (legacyValue == null) return null;

  try {
    await writeNativeSecureValue(key, legacyValue);
    await AsyncStorage.removeItem(key);
  } catch {
    // If migration fails, return the legacy value for this read.
  }

  return legacyValue;
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    writeBrowserStorage(key, value);
    return;
  }

  await writeNativeSecureValue(key, value);
  await AsyncStorage.removeItem(key);
}

export async function removeSecureItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    removeBrowserStorage(key);
    return;
  }

  await removeNativeSecureValue(key);
  await AsyncStorage.removeItem(key);
}

export const secureStorageAdapter = {
  getItem: getSecureItem,
  setItem: setSecureItem,
  removeItem: removeSecureItem,
};
