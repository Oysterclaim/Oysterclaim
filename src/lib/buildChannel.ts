import Constants from "expo-constants";

const raw = String(
  (Constants.expoConfig as { extra?: { buildChannel?: string } } | null | undefined)?.extra?.buildChannel ??
    process.env.EXPO_PUBLIC_BUILD_CHANNEL ??
    "play",
)
  .trim()
  .toLowerCase();

export const buildChannel = raw === "fdroid" ? "fdroid" : "play";
export const isFdroidBuild = buildChannel === "fdroid";
