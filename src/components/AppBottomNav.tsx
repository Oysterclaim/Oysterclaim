import { Pressable, Text, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../theme";

type NavRoute = "Claims" | "MyClaims" | "Profile";
type ScreenRoute = "Claims" | "MyClaims" | "Profile";

type NavigationLike = {
  navigate: (screen: ScreenRoute) => void;
};

type Props = {
  activeRoute: NavRoute;
  navigation: NavigationLike;
};

export const APP_BOTTOM_NAV_SPACE = 118;

type NavItemProps = {
  active: boolean;
  label: string;
  icon: "claims" | "my_claims" | "profile";
  onPress: () => void;
};

function TabIcon({ kind, active }: { kind: "claims" | "my_claims" | "profile"; active?: boolean }) {
  const color = active ? colors.primary : colors.textMuted;
  if (kind === "claims") {
    return (
      <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
        <Rect x={3.25} y={4.25} width={15.5} height={13.5} rx={3} stroke={color} strokeWidth={1.7} />
        <Path d="M7 8.25H15" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
        <Path d="M7 11.2H15" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
        <Path d="M7 14.15H12.2" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      </Svg>
    );
  }
  if (kind === "my_claims") {
    return (
      <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
        <Rect x={4} y={3.5} width={14} height={15} rx={2.5} stroke={color} strokeWidth={1.7} />
        <Path d="M8 11.25L10.15 13.4L14.6 8.95" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M8 6.8H14" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
    );
  }
  if (kind === "profile") {
    return (
      <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
        <Circle cx={11} cy={8} r={3.3} stroke={color} strokeWidth={1.7} />
        <Path d="M5 17C6.2 14.3 8.45 12.75 11 12.75C13.55 12.75 15.8 14.3 17 17" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
      <Rect x={4.5} y={4.5} width={13} height={13} rx={4.5} stroke={color} strokeWidth={1.6} />
      <Circle cx={11} cy={11} r={1.8} fill={color} />
    </Svg>
  );
}

function NavItem({ active, label, icon, onPress }: NavItemProps) {
  return (
    <Pressable onPress={onPress} style={[styles.navItem, active && styles.navItemActive]}>
      <View style={[styles.iconCircle, active && styles.iconCircleActive]}>
        <TabIcon kind={icon} active={active} />
      </View>
      <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
    </Pressable>
  );
}

export function AppBottomNav({ activeRoute, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const roomy = width > 430;
  const bottomInset = Math.max(insets.bottom, 8);

  return (
    <View pointerEvents="box-none" style={styles.host}>
      <View style={[styles.navCard, { marginBottom: bottomInset, marginHorizontal: compact ? 10 : roomy ? 18 : 14 }]}>
        <NavItem
          active={activeRoute === "Claims"}
          label="Claims"
          icon="claims"
          onPress={() => {
            if (activeRoute !== "Claims") navigation.navigate("Claims");
          }}
        />
        <NavItem
          active={activeRoute === "MyClaims"}
          label="Your claims"
          icon="my_claims"
          onPress={() => {
            if (activeRoute !== "MyClaims") navigation.navigate("MyClaims");
          }}
        />
        <NavItem
          active={activeRoute === "Profile"}
          label="Profile"
          icon="profile"
          onPress={() => {
            if (activeRoute !== "Profile") navigation.navigate("Profile");
          }}
        />
      </View>
    </View>
  );
}

const styles = {
  host: {
    position: "absolute" as const,
    left: 0,
    right: 0,
    bottom: 0,
  },
  navCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.18)",
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    shadowColor: "#0C1C16",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  navItem: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 14,
  },
  navItemActive: {
    backgroundColor: "rgba(33,122,85,0.07)",
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  iconCircleActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(21,63,51,0.14)",
  },
  navLabel: {
    fontSize: 11,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  navLabelActive: {
    color: colors.primary,
  },
};
