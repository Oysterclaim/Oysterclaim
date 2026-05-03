import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { SECURE_STORE_OPTIONS } from "./secureStoreOptions";

const HAS_PAYMENT_METHOD_KEY = "claimly_has_payment_method";
const PAYMENT_METHOD_ID_KEY = "claimly_payment_method_id";
const PERSISTENCE_BONUS_GRANTED_KEY = "claimly_persistence_bonus_granted_v1";
const PERSISTENCE_BONUS_REMAINING_KEY = "claimly_persistence_bonus_remaining_v1";
const SUBMITTED_CLAIM_BILLING_UNLOCK_KEY = "claimly_submitted_claim_billing_unlock_v1";

async function readSecureString(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    return null;
  }
}

async function writeSecureString(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS);
}

async function deleteSecureString(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS);
  } catch {
    // Best-effort cleanup for legacy values.
  }
}

export async function hasPaymentMethod(): Promise<boolean> {
  const secureRaw = await readSecureString(HAS_PAYMENT_METHOD_KEY);
  if (secureRaw != null) return secureRaw === "true";

  const legacyRaw = await AsyncStorage.getItem(HAS_PAYMENT_METHOD_KEY);
  if (legacyRaw != null) {
    await writeSecureString(HAS_PAYMENT_METHOD_KEY, legacyRaw);
    await AsyncStorage.removeItem(HAS_PAYMENT_METHOD_KEY);
  }
  return legacyRaw === "true";
}

export async function setPaymentMethodVerified(paymentMethodId?: string): Promise<void> {
  await writeSecureString(HAS_PAYMENT_METHOD_KEY, "true");
  await AsyncStorage.removeItem(HAS_PAYMENT_METHOD_KEY);

  if (paymentMethodId != null) {
    await writeSecureString(PAYMENT_METHOD_ID_KEY, paymentMethodId);
    await AsyncStorage.removeItem(PAYMENT_METHOD_ID_KEY);
  }
}

export async function getPaymentMethodId(): Promise<string | null> {
  const secureValue = await readSecureString(PAYMENT_METHOD_ID_KEY);
  if (secureValue != null) return secureValue;

  const legacyValue = await AsyncStorage.getItem(PAYMENT_METHOD_ID_KEY);
  if (legacyValue != null) {
    await writeSecureString(PAYMENT_METHOD_ID_KEY, legacyValue);
    await AsyncStorage.removeItem(PAYMENT_METHOD_ID_KEY);
  }
  return legacyValue;
}

export async function clearPaymentMethod(): Promise<void> {
  await deleteSecureString(HAS_PAYMENT_METHOD_KEY);
  await deleteSecureString(PAYMENT_METHOD_ID_KEY);
  await AsyncStorage.multiRemove([HAS_PAYMENT_METHOD_KEY, PAYMENT_METHOD_ID_KEY]);
}

export async function hasSubmittedClaimBillingUnlock(): Promise<boolean> {
  return (await AsyncStorage.getItem(SUBMITTED_CLAIM_BILLING_UNLOCK_KEY)) === "true";
}

export async function markSubmittedClaimBillingUnlock(): Promise<void> {
  await AsyncStorage.setItem(SUBMITTED_CLAIM_BILLING_UNLOCK_KEY, "true");
}

async function readInt(key: string): Promise<number> {
  const raw = await AsyncStorage.getItem(key);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.floor(parsed);
}

export async function consumePersistenceBonusClaimIfAvailable(): Promise<boolean> {
  const remaining = await readInt(PERSISTENCE_BONUS_REMAINING_KEY);
  if (remaining <= 0) return false;
  await AsyncStorage.setItem(PERSISTENCE_BONUS_REMAINING_KEY, String(Math.max(0, remaining - 1)));
  return true;
}

export async function grantPersistenceBonusClaim(): Promise<boolean> {
  const alreadyGranted = (await AsyncStorage.getItem(PERSISTENCE_BONUS_GRANTED_KEY)) === "true";
  if (alreadyGranted) return false;
  await AsyncStorage.multiSet([
    [PERSISTENCE_BONUS_GRANTED_KEY, "true"],
    [PERSISTENCE_BONUS_REMAINING_KEY, "1"],
  ]);
  return true;
}
