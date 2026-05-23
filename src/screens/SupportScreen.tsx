import { useMemo, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AllowlistBlockModal } from "../components/AllowlistBlockModal";
import { getDonationUrl } from "../lib/donations";
import { isSupportWebExternalHandoff, isSupportWebUrlAllowed } from "../lib/supportWebAllowlist";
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
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);

  const handleRetry = () => {
    setError(null);
    setReloadToken((value) => value + 1);
  };

  const handleShouldStartLoad = (request: ShouldStartLoadRequest): boolean => {
    const nextUrl = String(request.url || "").trim();
    if (!nextUrl) return true;

    if (isSupportWebExternalHandoff(nextUrl)) {
      void Linking.openURL(nextUrl);
      return false;
    }

    if (isSupportWebUrlAllowed(nextUrl)) return true;

    setBlockedUrl(nextUrl);
    return false;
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
        <View style={styles.headerSpacer} />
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
          <WebView
            key={`support-web-${reloadToken}`}
            source={{ uri: startUrl }}
            style={styles.webview}
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onError={(event) => {
              const description = String(event.nativeEvent?.description || "").trim();
              setError(description || "A loading error occurred.");
            }}
            onHttpError={(event) => {
              const status = Number(event.nativeEvent?.statusCode || 0);
              if (status >= 400) {
                setError(`Server returned ${status}.`);
              }
            }}
          />
        </View>
      )}

      <AllowlistBlockModal
        visible={Boolean(blockedUrl)}
        blockedUrl={blockedUrl ?? startUrl}
        onOpenBrowser={() => {
          const url = blockedUrl ?? startUrl;
          setBlockedUrl(null);
          void Linking.openURL(url);
        }}
        onBackToQueue={() => setBlockedUrl(null)}
        backLabel="Go back"
      />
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
  headerSpacer: {
    minWidth: 62,
  },
  viewerContainer: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  webview: {
    flex: 1,
    backgroundColor: "#fff",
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
