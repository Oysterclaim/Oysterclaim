import { useState } from "react";
import { Linking, Pressable, View, type ViewStyle } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { AppIcon } from "./AppIcon";
import { getDonationUrl, isDonationEnabled } from "../lib/donations";
import { emitAppEvent } from "../lib/appEvents";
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

  const pressableStyle =
    variant === "header"
      ? ({ pressed }: { pressed: boolean }) => [styles.headerAction, pressed ? styles.headerActionPressed : null]
      : ({ pressed }: { pressed: boolean }) => [styles.inlineHeart, pressed ? styles.inlineHeartPressed : null];

  const handlePress = async () => {
    const donationUrl = getDonationUrl();
    void emitAppEvent("donation_opened", {
      properties: {
        claim_id: claimId ?? null,
        donation_configured: isDonationEnabled(),
      },
    });

    if (!isDonationEnabled()) {
      setFeeModal({ claimId, amountCents: 1000 });
      return;
    }

    try {
      await WebBrowser.openBrowserAsync(donationUrl, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      });
    } catch {
      try {
        await Linking.openURL(donationUrl);
      } catch {
        setFeeModal({ claimId, amountCents: 1000 });
      }
    }
  };

  return (
    <>
      <Pressable style={pressableStyle} onPress={() => void handlePress()} hitSlop={8}>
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
