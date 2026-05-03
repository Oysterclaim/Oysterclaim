import { logWarn } from "./runtimeLogger";

type ResetListener = () => void;

const listeners = new Set<ResetListener>();

export function requestOnboardingReset(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (err) {
      logWarn("Onboarding reset listener failed", err);
    }
  }
}

export function subscribeOnboardingReset(listener: ResetListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
