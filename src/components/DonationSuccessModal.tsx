import { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, Modal, Pressable, Text, View, type ViewStyle } from "react-native";
import { colors } from "../theme";

type Props = {
  visible: boolean;
  onClose: () => void;
};

const CONFETTI_COLORS = ["#153F33", "#217A55", "#F3C969", "#F7E7B4", "#E98E86", "#D7EDE3"];

export function DonationSuccessModal({ visible, onClose }: Props) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 14 }, (_, index) => ({
        left: 10 + (index % 7) * 12,
        size: index % 3 === 0 ? 10 : 8,
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        rotateStart: index % 2 === 0 ? "-18deg" : "18deg",
        rotateEnd: index % 2 === 0 ? "18deg" : "-18deg",
      })),
    [],
  );
  const progressRefs = useRef(pieces.map(() => new Animated.Value(0)));

  useEffect(() => {
    if (!visible) {
      progressRefs.current.forEach((value) => value.setValue(0));
      return;
    }

    const animations = progressRefs.current.map((value, index) =>
      Animated.timing(value, {
        toValue: 1,
        duration: 900 + index * 20,
        delay: index * 35,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    );

    Animated.stagger(24, animations).start();
  }, [visible, pieces]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View style={styles.confettiArea}>
            {pieces.map((piece, index) => {
              const progress = progressRefs.current[index];
              return (
                <Animated.View
                  key={`confetti-${piece.left}-${piece.size}-${piece.color}-${piece.rotateStart}`}
                  style={[
                    styles.confettiPiece,
                    {
                      left: `${piece.left}%`,
                      width: piece.size,
                      height: piece.size * 1.6,
                      backgroundColor: piece.color,
                      transform: [
                        {
                          translateY: progress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-12, 72],
                          }),
                        },
                        {
                          rotate: progress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [piece.rotateStart, piece.rotateEnd],
                          }),
                        },
                      ],
                      opacity: progress.interpolate({
                        inputRange: [0, 0.85, 1],
                        outputRange: [0, 1, 0],
                      }),
                    },
                  ]}
                />
              );
            })}
          </View>

          <Text style={styles.title}>Thanks for donating</Text>
          <Text style={styles.body}>Your donation was received.</Text>

          <Pressable onPress={onClose} style={styles.button}>
            <Text style={styles.buttonText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = {
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#fff",
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 18,
    alignItems: "center" as const,
  } as ViewStyle,
  confettiArea: {
    width: "100%",
    height: 88,
    overflow: "hidden" as const,
    marginBottom: 6,
  } as ViewStyle,
  confettiPiece: {
    position: "absolute" as const,
    top: 0,
    borderRadius: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  body: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
    textAlign: "center" as const,
  },
  button: {
    marginTop: 18,
    minWidth: 120,
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center" as const,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
