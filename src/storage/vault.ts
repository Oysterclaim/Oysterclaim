import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { claimIdKeyVariants, resolveCanonicalClaimId } from "../lib/claimIdAliases";
import { SECURE_STORE_OPTIONS } from "./secureStoreOptions";

export type SecretType = "claim_id" | "pin" | "account_number" | "ssn_last4" | "vin" | "vin_last7" | "other";

export type VaultItem = {
  secretType: SecretType;
  claimId: string | null; // null = global fallback, otherwise scoped to one claim
  displayHint: string; // e.g. "**** 4821" - safe hint, never the full secret
  createdAt: string; // ISO timestamp
  lastUsedAt: string | null; // ISO timestamp
};

export type SecretScopeOptions = {
  claimId?: string | null;
  allowGlobalFallback?: boolean;
};

const VAULT_INDEX_KEY = "claimly_vault_index_v1";
const SECRET_KEY_PREFIX = "claimly_vault_secret_";
const SECRET_TYPES: readonly SecretType[] = [
  "claim_id",
  "pin",
  "account_number",
  "ssn_last4",
  "vin",
  "vin_last7",
  "other",
];

const SECRET_TYPE_ALIAS_MAP: Record<string, SecretType> = {
  claim_number: "claim_id",
  class_member_id: "claim_id",
  unique_id: "claim_id",
  notice_id: "claim_id",
  passcode: "pin",
  password: "pin",
  netuser: "claim_id",
  netpass: "pin",
};

function canUseBrowserStorage(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && !!window.localStorage;
}

function readBrowserSecret(key: string): string | null {
  if (!canUseBrowserStorage()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeBrowserSecret(key: string, value: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Best effort only.
  }
}

function deleteBrowserSecret(key: string): void {
  if (!canUseBrowserStorage()) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Best effort only.
  }
}

async function safeSecureStoreSetItem(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
  } catch {
    writeBrowserSecret(key, value);
  }
}

async function safeSecureStoreGetItem(key: string): Promise<string | null> {
  try {
    const value = await SecureStore.getItemAsync(key);
    if (value != null) return value;
  } catch {
    // Fall through to browser storage.
  }
  return readBrowserSecret(key);
}

async function safeSecureStoreDeleteItem(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore and still clear browser fallback.
  }
  deleteBrowserSecret(key);
}

// Store encrypted secrets in SecureStore, index metadata in AsyncStorage
// Format: `claimly_vault_secret_${secretType}` or `claimly_vault_secret_${secretType}__${claimId}`

export function buildSecretDisplayHint(rawValue: string): string {
  const value = String(rawValue || "").trim();
  if (!value) return "****";
  if (value.length <= 3) return "****";
  if (value.length <= 6) return `**** ${value.slice(-1)}`;
  if (value.length <= 10) return `**** ${value.slice(-2)}`;
  return `**** ${value.slice(-4)}`;
}

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isSecretType(value: unknown): value is SecretType {
  return typeof value === "string" && SECRET_TYPES.includes(value as SecretType);
}

function normalizeSecretTypeKey(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
}

export function canonicalizeSecretType(value: string): SecretType {
  const normalized = normalizeSecretTypeKey(value);
  if (isSecretType(normalized)) return normalized;
  return SECRET_TYPE_ALIAS_MAP[normalized] || "other";
}

function normalizeClaimId(claimId: string | null | undefined): string | null {
  if (!claimId) return null;
  const trimmed = claimId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function encodeClaimIdForKey(claimId: string): string {
  return claimId.replace(/[^A-Za-z0-9_-]/g, "_");
}

function buildSecretKey(secretType: SecretType, claimId?: string | null): string {
  const normalizedClaimId = normalizeClaimId(claimId);
  if (!normalizedClaimId) return `${SECRET_KEY_PREFIX}${secretType}`;
  return `${SECRET_KEY_PREFIX}${secretType}__${encodeClaimIdForKey(normalizedClaimId)}`;
}

function sameResolvedClaimScope(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeClaimId(a);
  const nb = normalizeClaimId(b);
  if (na == null && nb == null) return true;
  if (na == null || nb == null) return false;
  return resolveCanonicalClaimId(na) === resolveCanonicalClaimId(nb);
}

function dedupeVaultItems(items: VaultItem[]): VaultItem[] {
  const byKey = new Map<string, VaultItem>();
  for (const item of items) {
    const cid = item.claimId ? resolveCanonicalClaimId(item.claimId) : null;
    const migrated: VaultItem = { ...item, claimId: cid };
    const key = `${migrated.secretType}__${cid ?? "global"}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, migrated);
      continue;
    }
    const prevTime = Date.parse(prev.lastUsedAt || prev.createdAt);
    const nextTime = Date.parse(migrated.lastUsedAt || migrated.createdAt);
    byKey.set(key, nextTime >= prevTime ? migrated : prev);
  }
  return Array.from(byKey.values());
}

function vaultIndexNeedsPersist(before: VaultItem[], after: VaultItem[]): boolean {
  if (before.length !== after.length) return true;
  const sig = (rows: VaultItem[]) =>
    JSON.stringify(
      [...rows].sort((a, b) => {
        const ak = `${a.secretType}__${a.claimId ?? ""}`;
        const bk = `${b.secretType}__${b.claimId ?? ""}`;
        return ak.localeCompare(bk);
      }),
    );
  return sig(before) !== sig(after);
}

async function readVaultIndex(): Promise<VaultItem[]> {
  const raw = await AsyncStorage.getItem(VAULT_INDEX_KEY);
  const parsed = safeParse(raw);
  if (!Array.isArray(parsed)) return [];

  const validItems: VaultItem[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;

    const secretType = (item as { secretType?: unknown }).secretType;
    const claimId = (item as { claimId?: unknown }).claimId;
    const displayHint = (item as { displayHint?: unknown }).displayHint;
    const createdAt = (item as { createdAt?: unknown }).createdAt;
    const lastUsedAt = (item as { lastUsedAt?: unknown }).lastUsedAt;

    if (!isSecretType(secretType)) continue;
    if (!(typeof claimId === "string" || claimId === null || typeof claimId === "undefined")) continue;
    if (typeof displayHint !== "string") continue;
    if (typeof createdAt !== "string") continue;
    if (!(typeof lastUsedAt === "string" || lastUsedAt === null || typeof lastUsedAt === "undefined")) continue;

    validItems.push({
      secretType,
      claimId: normalizeClaimId(typeof claimId === "string" ? claimId : null),
      displayHint,
      createdAt,
      lastUsedAt: typeof lastUsedAt === "string" ? lastUsedAt : null,
    });
  }
  const deduped = dedupeVaultItems(validItems);
  if (vaultIndexNeedsPersist(validItems, deduped)) {
    await writeVaultIndex(deduped);
  }
  return deduped;
}

async function writeVaultIndex(items: VaultItem[]): Promise<void> {
  await AsyncStorage.setItem(VAULT_INDEX_KEY, JSON.stringify(items));
}

/**
 * List all vault items (metadata only, never plaintext secrets).
 */
export async function listVaultItems(): Promise<VaultItem[]> {
  const items = await readVaultIndex();
  return [...items].sort((a, b) => {
    const aTime = Date.parse(a.lastUsedAt || a.createdAt);
    const bTime = Date.parse(b.lastUsedAt || b.createdAt);
    return bTime - aTime;
  });
}

/**
 * Store a secret in the vault.
 * The actual secret is encrypted and stored in SecureStore.
 * Only metadata (type, hint, timestamps) is returned.
 */
export async function storeSecret(
  secretTypeRaw: string,
  plaintext: string,
  displayHint: string,
  options?: SecretScopeOptions,
): Promise<VaultItem> {
  const secretType = canonicalizeSecretType(secretTypeRaw);
  const items = await readVaultIndex();
  const now = new Date().toISOString();
  const rawClaimId = normalizeClaimId(options?.claimId);
  const claimId = rawClaimId ? resolveCanonicalClaimId(rawClaimId) : null;

  const existingIndex = items.findIndex(
    (item) => item.secretType === secretType && sameResolvedClaimScope(item.claimId, rawClaimId),
  );
  const item: VaultItem = {
    secretType,
    claimId,
    displayHint,
    createdAt: existingIndex >= 0 ? items[existingIndex].createdAt : now,
    lastUsedAt: now,
  };

  const secretKey = buildSecretKey(secretType, claimId);
  await safeSecureStoreSetItem(secretKey, plaintext);
  if (rawClaimId && claimId) {
    for (const variant of claimIdKeyVariants(rawClaimId)) {
      if (variant === claimId) continue;
      try {
        await safeSecureStoreDeleteItem(buildSecretKey(secretType, variant));
      } catch {
        /* key may not exist */
      }
    }
  }

  if (existingIndex >= 0) {
    items[existingIndex] = item;
  } else {
    items.push(item);
  }
  await writeVaultIndex(dedupeVaultItems(items));

  return item;
}

/**
 * Retrieve a plaintext secret from the vault.
 * Returns null if not found.
 */
export async function getSecret(secretTypeRaw: string, options?: SecretScopeOptions): Promise<string | null> {
  const secretType = canonicalizeSecretType(secretTypeRaw);
  const rawClaimId = normalizeClaimId(options?.claimId);
  const claimId = rawClaimId ? resolveCanonicalClaimId(rawClaimId) : null;
  const allowGlobalFallback = options?.allowGlobalFallback !== false;

  if (claimId) {
    const variants = rawClaimId ? claimIdKeyVariants(rawClaimId) : [claimId];
    for (const variant of variants) {
      const scopedKey = buildSecretKey(secretType, variant);
      const scopedValue = await safeSecureStoreGetItem(scopedKey);
      if (scopedValue) return scopedValue;
    }
  }

  if (!allowGlobalFallback) return null;

  // Backward-compatible global fallback.
  const globalKey = buildSecretKey(secretType, null);
  return await safeSecureStoreGetItem(globalKey);
}

/**
 * Delete a secret from the vault.
 */
export async function deleteSecret(secretTypeRaw: string, options?: SecretScopeOptions): Promise<void> {
  const secretType = canonicalizeSecretType(secretTypeRaw);
  const rawClaimId = normalizeClaimId(options?.claimId);
  const variants = rawClaimId ? claimIdKeyVariants(rawClaimId) : [];

  const items = await readVaultIndex();
  const filtered = items.filter((item) => {
    if (item.secretType !== secretType) return true;
    if (!rawClaimId) {
      return item.claimId != null;
    }
    if (item.claimId == null) return true;
    return !variants.includes(item.claimId);
  });
  await writeVaultIndex(filtered);

  if (!rawClaimId) {
    try {
      await safeSecureStoreDeleteItem(buildSecretKey(secretType, null));
    } catch {
      /* */
    }
    return;
  }
  for (const v of variants) {
    try {
      await safeSecureStoreDeleteItem(buildSecretKey(secretType, v));
    } catch {
      /* */
    }
  }
}

export async function resetVaultStorage(): Promise<void> {
  let items: VaultItem[] = [];
  try {
    items = await listVaultItems();
  } catch {
    items = [];
  }

  // Delete any indexed secrets.
  for (const item of items) {
    try {
      await deleteSecret(item.secretType, { claimId: item.claimId });
    } catch {
      // Best-effort only.
    }
  }

  // Hard-clear global keys for every secret type in case the index is corrupted.
  for (const type of SECRET_TYPES) {
    try {
      await safeSecureStoreDeleteItem(buildSecretKey(type, null));
    } catch {
      // Best-effort only.
    }
  }

  try {
    await AsyncStorage.removeItem(VAULT_INDEX_KEY);
  } catch {
    // Best-effort only.
  }
}
