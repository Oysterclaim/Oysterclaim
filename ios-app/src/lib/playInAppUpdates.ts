import Constants from "expo-constants";
import { NativeModules, Platform } from "react-native";

let hasCheckedThisLaunch = false;

function isExpoGoRuntime(): boolean {
  const ownership = (Constants as { appOwnership?: string } | undefined)?.appOwnership ?? "";
  return ownership === "expo";
}

function hasNativePlayUpdateModule(): boolean {
  return Boolean((NativeModules as Record<string, unknown> | undefined)?.SpInAppUpdates);
}

/**
 * Android Play In-App Updates (Immediate).
 * Safe no-op on iOS, Expo Go, dev mode, or when module is unavailable.
 */
export async function maybeStartImmediatePlayUpdate(): Promise<void> {
  if (hasCheckedThisLaunch) return;
  hasCheckedThisLaunch = true;

  if (Platform.OS !== "android") return;
  if (__DEV__) return;
  if (isExpoGoRuntime()) return;
  if (!hasNativePlayUpdateModule()) return;

  try {
    const updatesModule = await import("sp-react-native-in-app-updates");
    const SpInAppUpdates = updatesModule.default;
    const { IAUUpdateKind } = updatesModule;

    const inAppUpdates = new SpInAppUpdates(false);
    const result = await inAppUpdates.checkNeedsUpdate();
    if (!result?.shouldUpdate) return;

    const other = (result as { other?: { isImmediateUpdateAllowed?: boolean } } | null)?.other;
    if (other?.isImmediateUpdateAllowed === false) return;

    await inAppUpdates.startUpdate({
      updateType: IAUUpdateKind.IMMEDIATE,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn("[Oyster] Play in-app update check failed:", message);
  }
}

