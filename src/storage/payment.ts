import AsyncStorage from "@react-native-async-storage/async-storage";

const HAS_PAYMENT_METHOD_KEY = "claimly_has_payment_method";
const PAYMENT_METHOD_ID_KEY = "claimly_payment_method_id";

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
