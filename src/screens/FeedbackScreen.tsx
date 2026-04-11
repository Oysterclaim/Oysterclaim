import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { supabase } from "../lib/supabase";
import { emitAppEvent } from "../lib/appEvents";
import type { RootStackParamList } from "../navigation/types";
import { colors } from "../theme";
import { useAuth } from "../contexts/AuthContext";

type Props = NativeStackScreenProps<RootStackParamList, "Feedback">;
type FeedbackKind = "feedback" | "bug" | "idea";

const KIND_OPTIONS: Array<{ value: FeedbackKind; label: string }> = [
  { value: "feedback", label: "Feedback" },
  { value: "bug", label: "Bug" },
  { value: "idea", label: "Idea" },
];

export function FeedbackScreen({ navigation }: Props) {
  const { session } = useAuth();
  const [kind, setKind] = useState<FeedbackKind>("feedback");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      Alert.alert("Add feedback", "Write a quick note before sending.");
      return;
    }
    if (!session?.user?.id) {
      Alert.alert("Sign in required", "Please sign in before sending feedback.");
      return;
    }

    setSending(true);
    try {
      const { error } = await supabase.from("user_feedback_submissions").insert({
        user_id: session.user.id,
        email: session.user.email ?? null,
        kind,
        message: trimmed,
      });
      if (error) throw error;

      void emitAppEvent("feedback_submitted", {
        properties: {
          kind,
          message_length: trimmed.length,
        },
      });
      setMessage("");
      Alert.alert("Sent", "Thanks for the feedback.");
      navigation.goBack();
    } catch (err) {
      Alert.alert("Couldn't send", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Text style={styles.headerBackText}>Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Feedback</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>What should we improve?</Text>
        <Text style={styles.body}>Tell us what feels off, missing, or worth building next.</Text>

        <View style={styles.kindRow}>
          {KIND_OPTIONS.map((option) => {
            const selected = option.value === kind;
            return (
              <Pressable
                key={option.value}
                onPress={() => setKind(option.value)}
                style={[styles.kindChip, selected ? styles.kindChipSelected : null]}
              >
                <Text style={[styles.kindChipText, selected ? styles.kindChipTextSelected : null]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          multiline
          value={message}
          onChangeText={setMessage}
          placeholder="Write feedback..."
          placeholderTextColor="rgba(21,63,51,0.40)"
          style={styles.input}
          textAlignVertical="top"
          maxLength={1200}
        />

        <Pressable onPress={() => void handleSubmit()} disabled={sending} style={styles.submitButton}>
          <Text style={styles.submitButtonText}>{sending ? "Sending..." : "Send feedback"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = {
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    backgroundColor: colors.bg,
  },
  headerBack: { minWidth: 58, height: 36, alignItems: "flex-start" as const, justifyContent: "center" as const },
  headerBackText: { fontSize: 15, fontWeight: "700" as const, color: colors.primary },
  headerTitle: { fontSize: 20, fontWeight: "900" as const, color: colors.primary },
  headerSpacer: { width: 58, height: 36 },
  container: {
    padding: 18,
    paddingBottom: 36,
  },
  title: {
    fontSize: 24,
    fontWeight: "900" as const,
    color: colors.primary,
  },
  body: {
    marginTop: 8,
    marginBottom: 18,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
  kindRow: {
    flexDirection: "row" as const,
    gap: 10,
    marginBottom: 16,
  },
  kindChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#fff",
  },
  kindChipSelected: {
    backgroundColor: "#F6F7F6",
    borderColor: "rgba(21,63,51,0.22)",
  },
  kindChipText: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  kindChipTextSelected: {
    color: colors.primary,
  },
  input: {
    minHeight: 180,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    lineHeight: 21,
    color: colors.primary,
  },
  submitButton: {
    marginTop: 16,
    borderRadius: 16,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
