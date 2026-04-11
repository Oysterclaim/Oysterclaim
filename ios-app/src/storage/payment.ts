import AsyncStorage from "@react-native-async-storage/async-storage";

const HAS_PAYMENT_METHOD_KEY = "claimly_has_payment_method";
const PAYMENT_METHOD_ID_KEY = "claimly_payment_method_id";
const PERSISTENCE_BONUS_GRANTED_KEY = "claimly_persistence_bonus_granted_v1";
const PERSISTENCE_BONUS_REMAINING_KEY = "claimly_persistence_bonus_remaining_v1";
const SUBMITTED_CLAIM_BILLING_UNLOCK_KEY = "claimly_submitted_claim_billing_unlock_v1";

export async function hasPaymentMethod(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(HAS_PAYMENT_METHOD_KEY);
  return raw === "true";
}

export async function setPaymentMethodVerified(paymentMethodId?: string): Promise<void> {
  await AsyncStorage.setItem(HAS_PAYMENT_METHOD_KEY, "true");
  if (paymentMethodId != null) {
    await AsyncStorage.setItem(PAYMENT_METHOD_ID_KEY, paymentMethodId);
  }
}

export async function getPaymentMethodId(): Promise<string | null> {
  return await AsyncStorage.getItem(PAYMENT_METHOD_ID_KEY);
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
