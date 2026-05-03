import type { ReactNode } from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { colors } from "../theme";
import { SupportOysterHeartButton } from "./SupportOysterHeaderAction";

type Props = {
  horizontalPad?: number;
  title?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
};

export function AppScreenHeader({
  horizontalPad = 18,
  title = "oyster",
  showBack = false,
  onBackPress,
  leftSlot,
  rightSlot,
  onLayout,
}: Props) {
  const isBrandTitle = title.trim().toLowerCase() === "oyster";
  const hasLeftControl = Boolean(leftSlot) || showBack;

  return (
    <View style={[styles.header, { paddingHorizontal: horizontalPad }]} onLayout={onLayout}>
      <View style={[styles.sideSlot, !hasLeftControl && isBrandTitle ? styles.sideSlotCollapsed : null]}>
        {leftSlot ?? (showBack ? (
          <Pressable onPress={onBackPress} style={({ pressed }) => [styles.backButton, pressed ? styles.backButtonPressed : null]}>
            <Text style={styles.backButtonText}>{"<"}</Text>
          </Pressable>
        ) : null)}
      </View>
      <View style={[styles.titleWrap, isBrandTitle ? styles.titleWrapBrand : null]}>
        <Text style={[styles.titleText, isBrandTitle ? styles.titleTextBrand : styles.titleTextScreen]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={[styles.sideSlot, styles.sideSlotRight]}>
        {rightSlot ?? <SupportOysterHeartButton claimId={null} iconSize={16} variant="header" />}
      </View>
    </View>
  );
}

const styles = {
  header: {
    paddingVertical: 12,
    backgroundColor: colors.bg,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    minHeight: 56,
  },
  sideSlot: {
    width: 40,
    height: 36,
    alignItems: "flex-start" as const,
    justifyContent: "center" as const,
  },
  sideSlotCollapsed: {
    width: 0,
  },
  sideSlotRight: {
    alignItems: "flex-end" as const,
  },
  titleWrap: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  titleWrapBrand: {
    alignItems: "flex-start" as const,
  },
  titleText: {
    fontWeight: "900" as const,
  },
  titleTextBrand: {
    fontSize: 28,
    fontFamily: "FF Fago",
    color: colors.secondary,
  },
  titleTextScreen: {
    fontSize: 18,
    color: "#111111",
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(21,63,51,0.06)",
  },
  backButtonPressed: {
    backgroundColor: "rgba(21,63,51,0.12)",
  },
  backButtonText: {
    fontSize: 18,
    lineHeight: 18,
    fontWeight: "800" as const,
    color: colors.primary,
  },
};
