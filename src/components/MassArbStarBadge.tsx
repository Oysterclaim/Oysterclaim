import { Text, View } from "react-native";
import { PERSONAL_ARBITRATION_LABEL } from "../lib/individualLawsuitsCopy";
import { colors } from "../theme";
import { AppIcon } from "./AppIcon";

type Props = {
  size?: number;
};

/** Gold star for partner individual-lawsuit (mass arb) intake cards. */
export function MassArbStarBadge({ size = 16 }: Props) {
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(244,196,48,0.14)",
        borderWidth: 1,
        borderColor: "rgba(244,196,48,0.35)",
      }}
    >
      <AppIcon name="star" size={size} color="#F4C430" />
    </View>
  );
}

/** Star + short personal-arbitration label (inside route cards). */
export function MassArbStarHint({ label = PERSONAL_ARBITRATION_LABEL }: { label?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
      <MassArbStarBadge size={14} />
      <Text style={{ fontSize: 12, fontWeight: "700", color: colors.secondary }}>{label}</Text>
    </View>
  );
}
