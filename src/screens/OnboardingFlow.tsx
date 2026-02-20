import { useCallback, useEffect, useState } from "react";
import { Alert, Image, Pressable, SafeAreaView, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";

// Problem art from project root: problem-art/ (welcome = money.png, no-paywall = handshake.png)
const USE_PROBLEM_ART_WELCOME = true;
const USE_PROBLEM_ART_NO_PAYWALL = true;
import { useAuth } from "../contexts/AuthContext";
import { startGmailOAuthAsync } from "../lib/gmailAuth";
import { supabase } from "../lib/supabase";
import { colors } from "../theme";
import { writeProfile, type ProfileData } from "../storage/profile";
import { setOnboardingCompleted } from "../storage/onboarding";

const DEFAULT_PROFILE: ProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  street: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
};

type Props = {
  onComplete: () => void;
};

const VALUE_BULLETS = [
  "Find claims you actually qualify for",
  "Prefill everything so you don't retype your life",
  "Track deadlines and payouts so nothing slips through",
];

export function OnboardingFlow({ onComplete }: Props) {
  const { session } = useAuth();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<ProfileData>({ ...DEFAULT_PROFILE });
  const [saving, setSaving] = useState(false);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [welcomeExpanded, setWelcomeExpanded] = useState(1); // 1, 2, or 3 visible

  // Prefill email from auth session when available
  useEffect(() => {
    if (session?.user?.email && !profile.email) {
      setProfile((prev) => ({ ...prev, email: session.user.email ?? "" }));
    }
  }, [session?.user?.email]);

  const handleNext = useCallback(() => setStep((s) => s + 1), []);

  const handleProfileNext = useCallback(async () => {
    setSaving(true);
    try {
      await writeProfile(profile);
      setStep(4); // Go to Gmail step (skippable)
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }, [profile]);

  const handleGmailSkip = useCallback(() => setStep(5), []);
  const handleGmailConnect = useCallback(async () => {
    if (!session?.user?.id) return;
    setGmailLoading(true);
    try {
      const result = await startGmailOAuthAsync();
      if ("error" in result) {
        if (result.error !== "cancelled") {
          Alert.alert("Couldn't connect Gmail", result.error);
        }
        return;
      }
      const { error } = await supabase
        .from("gmail_tokens")
        .upsert(
          { user_id: session.user.id, refresh_token: result.refreshToken },
          { onConflict: "user_id" }
        );
      if (error) {
        Alert.alert("Error", "Gmail connected but saving failed. You can try again from Profile.");
        return;
      }
      setStep(5);
    } finally {
      setGmailLoading(false);
    }
  }, [session?.user?.id]);

  const handleGetStarted = useCallback(async () => {
    setSaving(true);
    try {
      await setOnboardingCompleted();
      onComplete();
    } catch (err) {
      Alert.alert("Error", err instanceof Error ? err.message : "Could not complete setup.");
    } finally {
      setSaving(false);
    }
  }, [onComplete]);

  const canAdvanceFromProfile =
    profile.firstName.trim() && profile.lastName.trim() && profile.email.trim();

  const { width: screenWidth } = useWindowDimensions();

  // Step 0: Welcome — problem art from assets/problem-art/welcome.png (set USE_PROBLEM_ART_WELCOME true when you add the file)
  if (step === 0) {
    const artWidth = Math.min(screenWidth - 48, 320);
    const artHeight = artWidth * 0.65;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.welcomeSlide}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>claimly</Text>
            <Text style={styles.welcomePunch}>
              Class action money is out there. Most of it stays there.
            </Text>
            {USE_PROBLEM_ART_WELCOME ? (
              <Image
                source={require("../../problem-art/money.png")}
                style={[styles.welcomeArt, { width: artWidth, height: artHeight }]}
                resizeMode="contain"
              />
            ) : (
              <View style={[styles.artPlaceholder, { width: artWidth, height: artHeight }]}>
                <Text style={styles.artPlaceholderText}>problem-art/ in project root</Text>
                <Text style={styles.artPlaceholderSub}>e.g. money.png</Text>
              </View>
            )}
            <Text style={styles.welcomeSub}>
              We find the claims. We fill the forms. You tap submit and wait for a check.
            </Text>
          </View>
          <Pressable
            style={styles.valueCard}
            onPress={() => setWelcomeExpanded((n) => (n < 3 ? n + 1 : n))}
          >
            <Text style={styles.valueCardTitle}>How it works</Text>
            {VALUE_BULLETS.slice(0, welcomeExpanded).map((line, i) => (
              <Text
                key={i}
                style={[styles.valueBullet, i === welcomeExpanded - 1 && welcomeExpanded < 3 && styles.valueBulletExpandHint]}
              >
                {line}
              </Text>
            ))}
            {welcomeExpanded < 3 ? (
              <View style={styles.valueExpandRow}>
                <Text style={styles.valueExpandTap}>
                  Tap for more ({welcomeExpanded} of 3)
                </Text>
                <Text style={styles.valueExpandChevron}>▼</Text>
              </View>
            ) : (
              <Text style={styles.valueExpandDone}>Simple as that.</Text>
            )}
          </Pressable>
          <Pressable style={styles.primaryButton} onPress={handleNext}>
            <Text style={styles.primaryButtonText}>Next</Text>
          </Pressable>
        </View>
        <View style={styles.dots}>
          <View style={[styles.dot, styles.dotActive]} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </View>
      </SafeAreaView>
    );
  }

  // Step 1: Claims missed — stats + dashboard-collage.png
  if (step === 1) {
    const collageWidth = Math.min(screenWidth - 48, 320);
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.slide}>
          <View style={styles.slideContent}>
            <Text style={styles.title}>Claims go unclaimed every year</Text>
            <Text style={styles.statLine}>
              In the US Alone — <Text style={styles.statAmount}>$35 billion</Text>
            </Text>
            <Text style={[styles.statLine, styles.statLineSpaced]}>
              The average adult — <Text style={styles.statAmount}>$400</Text>
            </Text>
            <Image
              source={require("../../problem-art/dashboard-collage.png")}
              style={[styles.collageArt, { width: collageWidth, height: collageWidth * 0.6 }]}
              resizeMode="contain"
            />
            <Text style={styles.howAboutYou}>How about you?</Text>
            <Pressable style={styles.primaryButton} onPress={handleNext}>
              <Text style={styles.primaryButtonText}>Next</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.dots}>
          <View style={styles.dot} />
          <View style={[styles.dot, styles.dotActive]} />
          <View style={styles.dot} />
        </View>
      </SafeAreaView>
    );
  }

  // Step 2: No paywall moment — verbatim title; problem art below
  if (step === 2) {
    const paywallArtWidth = Math.min(screenWidth - 48, 300);
    const paywallArtHeight = paywallArtWidth * 0.8;
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.slide}>
          <View style={styles.slideContent}>
            <Text style={styles.noPaywallHeader}>Simple as that.</Text>
            <Text style={styles.title}>No paywall moment</Text>
            <Text style={styles.noPaywallSub}>no pay no fee</Text>
            {USE_PROBLEM_ART_NO_PAYWALL ? (
              <Image
                source={require("../../problem-art/handshake.png")}
                style={[styles.noPaywallArt, { width: paywallArtWidth, height: paywallArtHeight, minHeight: 160 }]}
                resizeMode="contain"
              />
            ) : (
              <View style={[styles.artPlaceholder, { width: paywallArtWidth, height: paywallArtHeight, alignSelf: "center" }]}>
                <Text style={styles.artPlaceholderText}>problem-art/ in project root</Text>
                <Text style={styles.artPlaceholderSub}>e.g. handshake.png</Text>
              </View>
            )}
            <Pressable style={styles.primaryButton} onPress={handleNext}>
              <Text style={styles.primaryButtonText}>Next</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.dots}>
          <View style={styles.dot} />
          <View style={styles.dot} />
          <View style={[styles.dot, styles.dotActive]} />
        </View>
      </SafeAreaView>
    );
  }

  // Step 3: Profile form
  if (step === 3) {
    return (
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.formScroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContent}>
            <Text style={styles.title}>Your info</Text>
            <Text style={styles.subtitle}>
              Enter once. We'll fill in the boring stuff on every form so you don't have to.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>First name</Text>
              <TextInput
                style={styles.input}
                value={profile.firstName}
                onChangeText={(t) => setProfile({ ...profile, firstName: t })}
                placeholder="John"
                placeholderTextColor="rgba(21,63,51,0.4)"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Last name</Text>
              <TextInput
                style={styles.input}
                value={profile.lastName}
                onChangeText={(t) => setProfile({ ...profile, lastName: t })}
                placeholder="Doe"
                placeholderTextColor="rgba(21,63,51,0.4)"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={profile.email}
                onChangeText={(t) => setProfile({ ...profile, email: t })}
                placeholder="john@example.com"
                placeholderTextColor="rgba(21,63,51,0.4)"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={profile.phone}
                onChangeText={(t) => setProfile({ ...profile, phone: t })}
                placeholder="(555) 123-4567"
                placeholderTextColor="rgba(21,63,51,0.4)"
                keyboardType="phone-pad"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Street address</Text>
              <TextInput
                style={styles.input}
                value={profile.street}
                onChangeText={(t) => setProfile({ ...profile, street: t })}
                placeholder="123 Main St"
                placeholderTextColor="rgba(21,63,51,0.4)"
              />
            </View>
            <View style={styles.row}>
              <View style={[styles.field, styles.fieldCity]}>
                <Text style={styles.label}>City</Text>
                <TextInput
                  style={styles.input}
                  value={profile.city}
                  onChangeText={(t) => setProfile({ ...profile, city: t })}
                  placeholder="City"
                  placeholderTextColor="rgba(21,63,51,0.4)"
                />
              </View>
              <View style={[styles.field, styles.fieldRegion]}>
                <Text style={styles.label}>State / Region</Text>
                <TextInput
                  style={styles.input}
                  value={profile.region}
                  onChangeText={(t) => setProfile({ ...profile, region: t })}
                  placeholder="NY"
                  placeholderTextColor="rgba(21,63,51,0.4)"
                />
              </View>
            </View>
            <View style={styles.row}>
              <View style={[styles.field, styles.fieldPostal]}>
                <Text style={styles.label}>Postal code</Text>
                <TextInput
                  style={styles.input}
                  value={profile.postalCode}
                  onChangeText={(t) => setProfile({ ...profile, postalCode: t })}
                  placeholder="10001"
                  placeholderTextColor="rgba(21,63,51,0.4)"
                />
              </View>
              <View style={[styles.field, styles.fieldCountry]}>
                <Text style={styles.label}>Country</Text>
                <TextInput
                  style={styles.input}
                  value={profile.country}
                  onChangeText={(t) => setProfile({ ...profile, country: t })}
                  placeholder="US"
                  placeholderTextColor="rgba(21,63,51,0.4)"
                />
              </View>
            </View>

            <Pressable
              style={[styles.primaryButton, (!canAdvanceFromProfile || saving) && styles.buttonDisabled]}
              onPress={handleProfileNext}
              disabled={!canAdvanceFromProfile || saving}
            >
              <Text style={styles.primaryButtonText}>{saving ? "Saving…" : "Save & continue"}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Step 4: Gmail (skippable)
  if (step === 4) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.slide}>
          <View style={styles.slideContent}>
            <Text style={styles.title}>Connect Gmail</Text>
            <Text style={styles.subtitle}>
              Connect Gmail so we can track your settlements and notify you when you get paid. Just a few steps.
            </Text>
            <Pressable
              style={[styles.primaryButton, gmailLoading && styles.buttonDisabled]}
              onPress={handleGmailConnect}
              disabled={gmailLoading}
            >
              <Text style={styles.primaryButtonText}>{gmailLoading ? "Connecting…" : "Connect Gmail"}</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={handleGmailSkip}>
              <Text style={styles.secondaryButtonText}>Skip for now</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Step 5: Done
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.slide}>
        <View style={styles.slideContent}>
          <Text style={styles.title}>You're all set</Text>
          <Text style={styles.subtitle}>Go find some claims and get paid.</Text>
          <Pressable
            style={[styles.primaryButton, saving && styles.buttonDisabled]}
            onPress={handleGetStarted}
            disabled={saving}
          >
            <Text style={styles.primaryButtonText}>{saving ? "…" : "Get started"}</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  welcomeSlide: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 48,
    paddingBottom: 24,
    justifyContent: "space-between" as const,
  },
  logoContainer: { alignItems: "center" as const, marginBottom: 8 },
  logo: {
    fontSize: 42,
    fontWeight: "900" as const,
    color: colors.secondary,
    letterSpacing: 0.5,
  },
  welcomePunch: {
    fontSize: 20,
    fontWeight: "800" as const,
    color: colors.primary,
    marginTop: 48,
    marginBottom: 0,
    textAlign: "center" as const,
    paddingHorizontal: 8,
    lineHeight: 26,
  },
  welcomeArt: {
    marginTop: 4,
  },
  welcomeSub: {
    fontSize: 15,
    color: colors.textMuted,
    marginTop: 14,
    textAlign: "center" as const,
    paddingHorizontal: 12,
    lineHeight: 22,
  },
  artPlaceholder: {
    marginTop: 24,
    backgroundColor: "#F0EDE8",
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: "dashed" as const,
    borderColor: colors.border,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  artPlaceholderText: {
    fontSize: 15,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  artPlaceholderSub: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
    opacity: 0.9,
  },
  statLine: {
    fontSize: 15,
    color: colors.textMuted,
    marginBottom: 10,
    textAlign: "left" as const,
    lineHeight: 22,
  },
  statLineSpaced: {
    marginTop: 12,
  },
  statAmount: {
    fontSize: 28,
    fontWeight: "700" as const,
    color: colors.secondary,
  },
  collageArt: {
    marginTop: 20,
    alignSelf: "center" as const,
  },
  howAboutYou: {
    marginTop: 16,
    fontSize: 17,
    fontWeight: "600" as const,
    color: colors.primary,
    textAlign: "left" as const,
  },
  noPaywallHeader: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: colors.textMuted,
    marginTop: -80,
    marginBottom: 8,
    textAlign: "center" as const,
  },
  noPaywallSub: {
    fontSize: 18,
    fontWeight: "700" as const,
    color: colors.textMuted,
    marginBottom: 16,
    textAlign: "center" as const,
    fontStyle: "italic" as const,
  },
  noPaywallArt: {
    marginTop: 8,
    marginBottom: 8,
    alignSelf: "center" as const,
  },
  valueCard: {
    backgroundColor: "#F8F6F3",
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  valueCardTitle: {
    fontSize: 13,
    fontWeight: "800" as const,
    color: colors.textMuted,
    marginBottom: 12,
    textTransform: "uppercase" as const,
    letterSpacing: 0.8,
  },
  valueBullet: { fontSize: 15, color: colors.primary, marginBottom: 10 },
  valueBulletLast: { marginBottom: 0 },
  valueBulletExpandHint: { marginBottom: 4 },
  valueExpandRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    marginTop: 12,
    gap: 6,
  },
  valueExpandTap: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.primary,
  },
  valueExpandChevron: { fontSize: 12, color: colors.primary },
  valueExpandDone: { fontSize: 14, fontWeight: "700" as const, color: colors.secondary, marginTop: 8 },
  slide: {
    flex: 1,
    justifyContent: "center" as const,
    paddingHorizontal: 24,
    paddingBottom: 48,
  },
  slideContent: { maxWidth: 360, alignSelf: "center" as const, width: "100%" as const },
  formScroll: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 48 },
  formContent: { maxWidth: 360, alignSelf: "center" as const, width: "100%" as const },
  title: { fontSize: 26, fontWeight: "900" as const, color: colors.primary, marginBottom: 12 },
  subtitle: { fontSize: 16, color: colors.textMuted, marginBottom: 24, lineHeight: 22 },
  bullets: { marginBottom: 32 },
  bullet: { fontSize: 15, color: colors.primary, marginBottom: 8 },
  field: { marginBottom: 14 },
  fieldCity: { flex: 1, marginRight: 8 },
  fieldRegion: { flex: 0.6 },
  fieldPostal: { flex: 0.5, marginRight: 8 },
  fieldCountry: { flex: 0.5 },
  row: { flexDirection: "row" as const },
  label: { fontSize: 13, fontWeight: "700" as const, color: colors.primary, marginBottom: 6 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.primary,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center" as const,
    marginTop: 8,
  },
  primaryButtonText: { fontSize: 16, fontWeight: "900" as const, color: "#fff" },
  secondaryButton: {
    paddingVertical: 14,
    alignItems: "center" as const,
    marginTop: 8,
  },
  secondaryButtonText: { fontSize: 15, fontWeight: "700" as const, color: colors.textMuted },
  buttonDisabled: { opacity: 0.6 },
  dots: {
    flexDirection: "row" as const,
    justifyContent: "center" as const,
    gap: 8,
    paddingBottom: 32,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  dotActive: { backgroundColor: colors.primary, width: 20 },
};
