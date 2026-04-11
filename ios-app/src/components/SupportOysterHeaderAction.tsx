import { useState } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { AppIcon } from "./AppIcon";
import { ENABLE_STRIPE } from "../lib/featureFlags";
import { colors } from "../theme";
import { DonationSuccessModal } from "./DonationSuccessModal";
import { FeePaymentModal } from "./FeePaymentModal";

type HeartButtonProps = {
  claimId?: string | null;
  iconSize?: number;
  /** Header uses circular chip; claim row uses compact tap target */
  variant?: "header" | "inline";
};

export function SupportOysterHeartButton({ claimId = null, iconSize = 16, variant = "inline" }: HeartButtonProps) {
  const [feeModal, setFeeModal] = useState<{ claimId?: string | null; amountCents: number } | null>(null);
  const [successVisible, setSuccessVisible] = useState(false);

  if (!ENABLE_STRIPE) return null;

  const pressableStyle =
    variant === "header"
      ? ({ pressed }: { pressed: boolean }) => [styles.headerAction, pressed ? styles.headerActionPressed : null]
      : ({ pressed }: { pressed: boolean }) => [styles.inlineHeart, pressed ? styles.inlineHeartPressed : null];

  return (
    <>
      <Pressable style={pressableStyle} onPress={() => setFeeModal({ claimId, amountCents: 1000 })} hitSlop={8}>
        <AppIcon name="heart" size={iconSize} color={colors.primary} />
      </Pressable>

      {feeModal ? (
        <FeePaymentModal
          visible={true}
          claimId={feeModal.claimId}
          amountCents={feeModal.amountCents}
          onSuccess={() => {
            setFeeModal(null);
            setSuccessVisible(true);
          }}
          onCancel={() => setFeeModal(null)}
        />
      ) : null}

      <DonationSuccessModal visible={successVisible} onClose={() => setSuccessVisible(false)} />
    </>
  );
}

export function SupportOysterHeaderAction() {
  if (!ENABLE_STRIPE) return null;

  return (
    <View style={styles.headerWrap}>
      <SupportOysterHeartButton claimId={null} iconSize={16} variant="header" />
    </View>
  );
}

const styles = {
  headerWrap: {
    position: "absolute" as const,
    right: 6,
    top: 4,
    width: 36,
    height: 36,
  } as ViewStyle,
  headerAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(21,63,51,0.06)",
  },
  headerActionPressed: {
    backgroundColor: "rgba(21,63,51,0.12)",
  },
  inlineHeart: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(21,63,51,0.06)",
  },
  inlineHeartPressed: {
    backgroundColor: "rgba(21,63,51,0.12)",
  },
};
