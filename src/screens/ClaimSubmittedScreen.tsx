import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { BrandLogo } from "../components/BrandLogo";
import { isFdroidBuild } from "../lib/buildChannel";
import { formatClaimTitleForDisplay } from "../lib/claims";
import {
  countLifetimeSubmissions,
  resolvePostClaimSubmitPromptAction,
} from "../lib/postClaimSubmitPrompt";
import { EnjoyingOysterPromptModal } from "../components/EnjoyingOysterPromptModal";
import {
  runEnjoyingOysterPositivePath,
  trackEnjoyingOysterPromptNo,
  trackEnjoyingOysterPromptShown,
} from "../lib/enjoyingOysterPrompt";
import type { RootStackParamList } from "../navigation/types";
import { useQueue } from "../state/QueueContext";
import { colors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "ClaimSubmitted">;

const CONFETTI_COLORS = ["#153F33", "#217A55", "#F3C969", "#F7E7B4", "#E98E86", "#D7EDE3"];
const HOLD_MS = 1400;
const FADE_OUT_MS = 420;

export function ClaimSubmittedScreen({ navigation, route }: Props) {
  const queue = useQueue();
  const brand = String(route.params?.brand || "").trim();
  const title = String(route.params?.title || "").trim();
  const displayTitle = useMemo(() => {
    if (!title) return brand || "Your claim";
    return formatClaimTitleForDisplay({ title, country_code: "US" }, "US");
  }, [brand, title]);

  const screenOpacity = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(0.4)).current;
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(14)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.88)).current;

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 16 }, (_, index) => ({
        left: 6 + (index % 8) * 11,
        size: index % 3 === 0 ? 10 : 7,
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        rotateStart: index % 2 === 0 ? "-22deg" : "22deg",
        rotateEnd: index % 2 === 0 ? "24deg" : "-24deg",
      })),
    [],
  );
  const confettiProgress = useRef(confettiPieces.map(() => new Animated.Value(0))).current;
  const navigatedRef = useRef(false);
  const [enjoyingPromptVisible, setEnjoyingPromptVisible] = useState(false);
  const enjoyingChoiceRef = useRef<((choice: "yes" | "no" | "dismiss") => void) | null>(null);

  const waitForEnjoyingPromptChoice = useCallback((): Promise<"yes" | "no" | "dismiss"> => {
    return new Promise((resolve) => {
      enjoyingChoiceRef.current = resolve;
      trackEnjoyingOysterPromptShown("post_claim_submit");
      setEnjoyingPromptVisible(true);
    });
  }, []);

  const finishEnjoyingPrompt = useCallback((choice: "yes" | "no" | "dismiss") => {
    setEnjoyingPromptVisible(false);
    const resolve = enjoyingChoiceRef.current;
    enjoyingChoiceRef.current = null;
    resolve?.(choice);
  }, []);

  const exitAfterCelebration = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (isFdroidBuild) {
      navigation.replace("Support", { title: "Support Oyster" });
      return;
    }
    void (async () => {
      const lifetimeSubmitIndex = countLifetimeSubmissions(queue.statusById);
      const prompt = await resolvePostClaimSubmitPromptAction(lifetimeSubmitIndex);
      // Native Play sheet must run while this screen is still visible (foreground Activity).
      let navigateToFeedback = false;
      if (prompt === "play_review") {
        const choice = await waitForEnjoyingPromptChoice();
        if (choice === "yes") {
          await runEnjoyingOysterPositivePath("post_claim_submit");
          // Keep this screen foreground briefly so Play can attach the review sheet.
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (choice === "no") {
          trackEnjoyingOysterPromptNo("post_claim_submit");
          navigateToFeedback = true;
        }
      }
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: FADE_OUT_MS,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        if (navigateToFeedback) {
          navigation.navigate("Feedback", { source: "enjoying_prompt_post_claim" });
          return;
        }
        if (prompt === "donation") {
          navigation.navigate("MyClaims", { requestPostSubmitDonation: true });
          return;
        }
        navigation.navigate("MyClaims");
      });
    })();
  }, [navigation, queue.statusById, screenOpacity, waitForEnjoyingPromptChoice]);

  useEffect(() => {
    const confettiAnimations = confettiProgress.map((value, index) =>
      Animated.timing(value, {
        toValue: 1,
        duration: 880 + index * 18,
        delay: 120 + index * 28,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    );

    Animated.parallel([
      Animated.timing(screenOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(80),
        Animated.parallel([
          Animated.spring(badgeScale, {
            toValue: 1,
            friction: 6,
            tension: 90,
            useNativeDriver: true,
          }),
          Animated.timing(badgeOpacity, {
            toValue: 1,
            duration: 260,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(220),
        Animated.parallel([
          Animated.timing(textOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(textTranslateY, {
            toValue: 0,
            friction: 8,
            tension: 70,
            useNativeDriver: true,
          }),
          Animated.timing(logoOpacity, {
            toValue: 1,
            duration: 320,
            useNativeDriver: true,
          }),
          Animated.spring(logoScale, {
            toValue: 1,
            friction: 7,
            tension: 80,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.stagger(22, confettiAnimations),
    ]).start();

    const exitTimer = setTimeout(() => {
      exitAfterCelebration();
    }, HOLD_MS);

    return () => {
      clearTimeout(exitTimer);
    };
  }, [
    badgeOpacity,
    badgeScale,
    confettiProgress,
    exitAfterCelebration,
    logoOpacity,
    logoScale,
    screenOpacity,
    textOpacity,
    textTranslateY,
  ]);

  return (
    <SafeAreaView style={styles.safe}>
      <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
        <Pressable
          style={styles.tapTarget}
          onPress={exitAfterCelebration}
          accessibilityRole="button"
        >
          <View style={styles.confettiArea} pointerEvents="none">
            {confettiPieces.map((piece, index) => {
              const progress = confettiProgress[index];
              return (
                <Animated.View
                  key={`done-confetti-${piece.left}-${piece.color}`}
                  style={[
                    styles.confettiPiece,
                    {
                      left: `${piece.left}%`,
                      width: piece.size,
                      height: piece.size * 1.55,
                      backgroundColor: piece.color,
                      transform: [
                        {
                          translateY: progress.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-18, 110],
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
                        inputRange: [0, 0.8, 1],
                        outputRange: [0, 1, 0],
                      }),
                    },
                  ]}
                />
              );
            })}
          </View>

          <Animated.View
            style={[
              styles.badgeWrap,
              {
                opacity: badgeOpacity,
                transform: [{ scale: badgeScale }],
              },
            ]}
          >
            <View style={styles.badgeCircle}>
              <Svg width={44} height={44} viewBox="0 0 44 44" fill="none">
                <Circle cx={22} cy={22} r={22} fill="#217A55" />
                <Path
                  d="M13 22.5L19 28.5L31 15.5"
                  stroke="#FFFFFF"
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
          </Animated.View>

          <Animated.View
            style={{
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
              alignItems: "center",
            }}
          >
            <Text style={styles.title}>All set</Text>
            <Text style={styles.subtitle}>Claim marked as filed in Oyster.</Text>
            {displayTitle ? (
              <Text style={styles.claimLine} numberOfLines={2}>
                {displayTitle}
              </Text>
            ) : null}
          </Animated.View>

          {brand ? (
            <Animated.View
              style={[
                styles.logoWrap,
                {
                  opacity: logoOpacity,
                  transform: [{ scale: logoScale }],
                },
              ]}
            >
              <BrandLogo brand={brand} size={52} borderRadius={14} />
            </Animated.View>
          ) : null}

          {isFdroidBuild ? (
            <Animated.Text style={[styles.hint, { opacity: textOpacity }]}>
              Opening support page...
            </Animated.Text>
          ) : null}
        </Pressable>
      </Animated.View>
      <EnjoyingOysterPromptModal
        visible={enjoyingPromptVisible}
        onYes={() => finishEnjoyingPrompt("yes")}
        onNotReally={() => finishEnjoyingPrompt("no")}
        onDismiss={() => finishEnjoyingPrompt("dismiss")}
      />
    </SafeAreaView>
  );
}

const styles = {
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  tapTarget: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 28,
  },
  confettiArea: {
    position: "absolute" as const,
    top: "18%" as const,
    left: 0,
    right: 0,
    height: 160,
    overflow: "hidden" as const,
  },
  confettiPiece: {
    position: "absolute" as const,
    top: 0,
    borderRadius: 2,
  },
  badgeWrap: {
    marginBottom: 22,
  },
  badgeCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(33,122,85,0.12)",
    shadowColor: "#217A55",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  title: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
    width: "100%" as const,
    maxWidth: 320,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    textAlign: "center" as const,
    fontWeight: "600" as const,
  },
  claimLine: {
    marginTop: 14,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "800" as const,
    color: colors.secondary,
    textAlign: "center" as const,
    maxWidth: 300,
  },
  logoWrap: {
    marginTop: 22,
    padding: 10,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.border,
  },
  hint: {
    position: "absolute" as const,
    bottom: 42,
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
};
