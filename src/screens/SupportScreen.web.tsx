import { createElement, useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { getDonationUrl } from "../lib/donations";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "Support">;

export function SupportScreen({ navigation, route }: Props) {
  const startUrl = useMemo(
    () => String(route.params?.url || getDonationUrl()).trim(),
    [route.params?.url],
  );
  const displayTitle = useMemo(
    () => String(route.params?.title || "Support Oyster").trim(),
    [route.params?.title],
  );
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const handleRetry = () => {
    setError(null);
    setReloadToken((value) => value + 1);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>{"<- Back"}</Text>
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {displayTitle}
        </Text>
        <Pressable onPress={() => void Linking.openURL(startUrl)} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>Browser</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Couldn't load support page</Text>
          <Text style={styles.errorBody}>{error}</Text>
          <View style={styles.errorActions}>
            <Pressable onPress={handleRetry} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Retry</Text>
            </Pressable>
            <Pressable
              onPress={() => void Linking.openURL(startUrl)}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Open in browser</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.viewerContainer}>
          {createElement("iframe", {
            key: `support-iframe-${reloadToken}`,
            src: startUrl,
            title: displayTitle,
            style: {
              flex: 1,
              width: "100%",
              height: "100%",
              border: "none",
              backgroundColor: "#fff",
            },
            onError: () => {
              setError("A loading error occurred.");
            },
          })}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  headerButton: {
    minWidth: 62,
    paddingVertical: 6,
  },
  headerButtonText: {
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: 12,
    textAlign: "center" as const,
    fontSize: 14,
    fontWeight: "800" as const,
    color: colors.primary,
  },
  viewerContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    minHeight: 0,
  },
  errorContainer: {
    flex: 1,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 22,
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "900" as const,
    color: colors.primary,
    textAlign: "center" as const,
  },
  errorBody: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.textMuted,
    textAlign: "center" as const,
  },
  errorActions: {
    width: "100%" as const,
    maxWidth: 340,
    gap: 10,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center" as const,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800" as const,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center" as const,
    backgroundColor: "#fff",
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "800" as const,
  },
};
