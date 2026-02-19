import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Step } from "../lib/adapters/types";
import { colors } from "../theme";

type Props = {
  step: Step | null;
  isCaptchaPage?: boolean;
  onSubmit: () => void;
  onExit: () => void;
};

const GENERIC_STEP: Step = {
  id: "generic",
  label: "Continue",
  match: {},
  instructions: ["Keep going on the official page.", "When you're done, tap 'I submitted' below."],
  prefill_actions: [],
};

export function WebViewOverlay({ step, isCaptchaPage = false, onSubmit, onExit }: Props) {
  const currentStep = step || GENERIC_STEP;
  const instructions = currentStep.instructions || [];
  const [instructionIndex, setInstructionIndex] = useState(0);

  // Auto-reset to first tip when step changes (page changed)
  useEffect(() => {
    setInstructionIndex(0);
  }, [currentStep.id]);

  const currentInstruction = instructions[instructionIndex] || instructions[0] || "Continue on the official page.";
  const hasMultipleInstructions = !isCaptchaPage && instructions.length > 1;

  const handleNextInstruction = () => {
    if (instructionIndex < instructions.length - 1) {
      setInstructionIndex(instructionIndex + 1);
    } else {
      // Loop back to first instruction
      setInstructionIndex(0);
    }
  };

  return (
    <View style={styles.overlay}>
      <View style={styles.content}>
        {/* On CAPTCHA page: minimal text only */}
        {isCaptchaPage ? (
          <>
            <Text style={styles.stepLabel}>Security check</Text>
            <Text style={styles.instruction}>Complete the check on the page above, then continue.</Text>
          </>
        ) : (
          <>
            {/* Step Label */}
            <Text style={styles.stepLabel}>{currentStep.label}</Text>
            {/* Current Instruction */}
            <Text style={styles.instruction}>{currentInstruction}</Text>
          </>
        )}

        {/* Next Tip Button (only when not on captcha and multiple instructions) */}
        {hasMultipleInstructions && (
          <Pressable onPress={handleNextInstruction} style={styles.nextTipButton}>
            <Text style={styles.nextTipText}>
              {instructionIndex < instructions.length - 1 ? "Next tip →" : "Show first tip"}
            </Text>
          </Pressable>
        )}

        {/* Action Buttons */}
        <View style={styles.actions}>
          <Pressable onPress={onExit} style={styles.exitButton}>
            <Text style={styles.exitButtonText}>Not now</Text>
          </Pressable>
          <Pressable onPress={onSubmit} style={styles.submitButton}>
            <Text style={styles.submitButtonText}>I submitted</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = {
  overlay: {
    position: "absolute" as const,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(255,255,255,0.98)",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  content: {
    alignItems: "center" as const,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: "800" as const,
    color: colors.textMuted,
    textTransform: "uppercase" as const,
    letterSpacing: 1,
    marginBottom: 8,
  },
  instruction: {
    fontSize: 14,
    color: colors.primary,
    lineHeight: 20,
    textAlign: "center" as const,
    marginBottom: 12,
    fontWeight: "600" as const,
  },
  nextTipButton: {
    marginBottom: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  nextTipText: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: "700" as const,
  },
  actions: {
    flexDirection: "row" as const,
    gap: 10,
    width: "100%" as const,
  },
  exitButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  exitButtonText: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
  submitButton: {
    flex: 2,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center" as const,
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: "900" as const,
    color: "#fff",
  },
};
