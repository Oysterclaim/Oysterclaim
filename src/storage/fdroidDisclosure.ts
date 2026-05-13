import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "oyster_fdroid_network_disclosure_ack_v1";

export async function hasAcknowledgedFdroidNetworkDisclosure(): Promise<boolean> {
  const v = String((await AsyncStorage.getItem(KEY)) ?? "").trim();
  return v === "1";
}

export async function acknowledgeFdroidNetworkDisclosure(): Promise<void> {
  await AsyncStorage.setItem(KEY, "1");
}
