import { Image, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import { getBrandLogoForWatchDisplay, getClaimBrandLogo } from "../data/claimBrandLogos";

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
  const source = breachDomain ? getBrandLogoForWatchDisplay(brand, breachDomain) : getClaimBrandLogo(brand);
  const label = normalize(brand) || normalize(breachDomain);

  if (!source || !label) return null;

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
      <Image source={source} style={[{ width: size, height: size, resizeMode: "contain" }, imageStyle]} />
    </View>
  );
}
