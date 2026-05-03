import { useMemo, useState } from "react";
import { Image, View, type ImageStyle, type ImageSourcePropType, type StyleProp, type ViewStyle } from "react-native";
import {
  getBrandLogoForWatchDisplay,
  getBundledBrandLogoForClaimBrand,
  getClaimBrandLogo,
  getRemoteBrandLogoForClaimBrand,
} from "../data/claimBrandLogos";
import { markRemoteLogoFailed, markRemoteLogoOk } from "../lib/logoCache";

type Props = {
  brand?: string | null;
  breachDomain?: string | null;
  size: number;
  borderRadius?: number;
  containerStyle?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
};

function normalize(value: string | null | undefined): string {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function BrandLogo({ brand, breachDomain, size, borderRadius = 12, containerStyle, imageStyle }: Props) {
  const bundledFallback = useMemo(() => getBundledBrandLogoForClaimBrand(brand), [brand]);
  const remotePrimary = useMemo(() => getRemoteBrandLogoForClaimBrand(brand), [brand]);
  const [forceBundled, setForceBundled] = useState(false);

  const source: ImageSourcePropType | undefined = useMemo(() => {
    if (breachDomain) return getBrandLogoForWatchDisplay(brand, breachDomain);
    if (forceBundled) return bundledFallback;
    // Remote-first for claims; fall back to bundled if remote can't load.
    return remotePrimary ?? getClaimBrandLogo(brand);
  }, [brand, breachDomain, bundledFallback, forceBundled, remotePrimary]);
  const label = normalize(brand) || normalize(breachDomain);

  if (!source || !label) return null;

  const remoteUri = typeof source === "object" && source != null && "uri" in source ? String((source as any).uri ?? "") : "";
  const isRemote = Boolean(remoteUri);
  const isHunterLogo = isRemote && /logos\.hunter\.io\//i.test(remoteUri);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          backgroundColor: "#FFFFFF",
        },
        containerStyle,
      ]}
    >
      <Image
        source={source}
        onError={() => {
          if (!forceBundled && bundledFallback) setForceBundled(true);
          if (isRemote) void markRemoteLogoFailed(remoteUri);
        }}
        onLoad={() => {
          if (isRemote) void markRemoteLogoOk(remoteUri);
        }}
        resizeMode={isHunterLogo ? "cover" : "contain"}
        style={[
          // Hunter logos frequently include extra padding; crop slightly and inset.
          isHunterLogo ? { width: Math.round(size * 0.92), height: Math.round(size * 0.92) } : { width: size, height: size },
          imageStyle,
        ]}
      />
    </View>
  );
}
