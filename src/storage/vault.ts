import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type SecretType = "claim_id" | "pin" | "account_number" | "ssn_last4" | "vin" | "vin_last7" | "other";

export type VaultItem = {
  secretType: SecretType;
  displayHint: string; // e.g. "•••• 4821" - safe hint, never the full secret
  createdAt: string; // ISO timestamp
  lastUsedAt: string | null; // ISO timestamp
};

const VAULT_INDEX_KEY = "claimly_vault_index_v1";

// Store encrypted secrets in SecureStore, index metadata in AsyncStorage
// Format: `claimly_vault_secret_${secretType}`

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readVaultIndex(): Promise<VaultItem[]> {
  const raw = await AsyncStorage.getItem(VAULT_INDEX_KEY);
  const parsed = safeParse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is VaultItem =>
      item &&
      typeof item === "object" &&
      typeof item.secretType === "string" &&
      typeof item.displayHint === "string" &&
      typeof item.createdAt === "string",
  );
}

async function writeVaultIndex(items: VaultItem[]): Promise<void> {
  await AsyncStorage.setItem(VAULT_INDEX_KEY, JSON.stringify(items));
}

/**
 * List all vault items (metadata only, never plaintext secrets).
 */
export async function listVaultItems(): Promise<VaultItem[]> {
  return await readVaultIndex();
}

/**
 * Store a secret in the vault.
 * The actual secret is encrypted and stored in SecureStore.
 * Only metadata (type, hint, timestamps) is returned.
 */
export async function storeSecret(
  secretType: SecretType,
  plaintext: string,
  displayHint: string,
): Promise<VaultItem> {
  const items = await readVaultIndex();
  const now = new Date().toISOString();

  // Find existing item of this type or create new
  const existingIndex = items.findIndex((item) => item.secretType === secretType);
  const item: VaultItem = {
    secretType,
    displayHint,
    createdAt: existingIndex >= 0 ? items[existingIndex].createdAt : now,
    lastUsedAt: now,
  };

  // Store encrypted secret in SecureStore
  const secretKey = `claimly_vault_secret_${secretType}`;
  await SecureStore.setItemAsync(secretKey, plaintext);

  // Update index
  if (existingIndex >= 0) {
    items[existingIndex] = item;
  } else {
    items.push(item);
  }
  await writeVaultIndex(items);

  return item;
}

/**
 * Retrieve a plaintext secret from the vault.
 * Returns null if not found.
 */
export async function getSecret(secretType: SecretType): Promise<string | null> {
  const secretKey = `claimly_vault_secret_${secretType}`;
  return await SecureStore.getItemAsync(secretKey);
}

/**
 * Delete a secret from the vault.
 */
export async function deleteSecret(secretType: SecretType): Promise<void> {
  const items = await readVaultIndex();
  const filtered = items.filter((item) => item.secretType !== secretType);
  await writeVaultIndex(filtered);

  const secretKey = `claimly_vault_secret_${secretType}`;
  await SecureStore.deleteItemAsync(secretKey);
}
