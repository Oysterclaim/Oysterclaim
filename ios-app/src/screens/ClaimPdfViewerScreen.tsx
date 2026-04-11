import { useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";

type Props = NativeStackScreenProps<RootStackParamList, "ClaimPdfViewer">;

export function ClaimPdfViewerScreen({ navigation, route }: Props) {
  const { url, title } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const displayTitle = useMemo(() => String(title || "Claim PDF").trim(), [title]);

  const handleRetry = () => {
    setError(null);
    setLoading(true);
    setReloadToken((value) => value + 1);
  };

  const handleOpenInBrowser = () => {
    void Linking.openURL(url);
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
        <Pressable onPress={handleOpenInBrowser} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>Browser</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Couldn't open PDF in app</Text>
          <Text style={styles.errorBody}>{error}</Text>
          <View style={styles.errorActions}>
            <Pressable onPress={handleRetry} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Retry</Text>
            </Pressable>
            <Pressable onPress={handleOpenInBrowser} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Open in browser</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.viewerContainer}>
          {loading ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Opening PDF...</Text>
            </View>
          ) : null}
          <WebView
            key={`pdf-viewer-${reloadToken}`}
            source={{ uri: url }}
            style={styles.webview}
            startInLoadingState
            originWhitelist={["https://*", "http://*", "file://*"]}
            onLoadStart={() => {
              setLoading(true);
            }}
            onLoadEnd={() => {
              setLoading(false);
            }}
            onError={(event) => {
              const description = String(event.nativeEvent?.description || "").trim();
              setLoading(false);
              setError(description || "A loading error occurred.");
            }}
            onHttpError={(event) => {
              setLoading(false);
              setError(`HTTP ${event.nativeEvent.statusCode}`);
            }}
          />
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
  },
  webview: {
    flex: 1,
    backgroundColor: "#fff",
  },
  loadingOverlay: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    alignItems: "center" as const,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: "rgba(245,240,232,0.95)",
  },
  loadingText: {
    marginTop: 8,
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: "600" as const,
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
