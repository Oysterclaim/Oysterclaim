import { AppState, Linking } from "react-native";

export type BrowserOpenResult = { type: "opened" };
export type BrowserAuthSessionResult =
  | { type: "success"; url: string }
  | { type: "cancel" };
export type BrowserAuthCompletionResult = {
  type: "failed";
  message: string;
};

let pendingCleanup: (() => void) | null = null;

export async function openBrowserAsync(url: string): Promise<BrowserOpenResult> {
  await Linking.openURL(url);
  return { type: "opened" };
}

export async function openAuthSessionAsync(
  url: string,
  redirectUrl?: string | null,
): Promise<BrowserAuthSessionResult> {
  if (pendingCleanup) {
    throw new Error("A browser auth session is already in progress.");
  }

  return new Promise<BrowserAuthSessionResult>(async (resolve, reject) => {
    let settled = false;
    let cancelTimer: ReturnType<typeof setTimeout> | null = null;
    let previousState = AppState.currentState;

    const finish = (result: BrowserAuthSessionResult) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve(result);
    };

    const scheduleCancel = () => {
      if (cancelTimer) {
        clearTimeout(cancelTimer);
      }

      cancelTimer = setTimeout(() => {
        finish({ type: "cancel" });
      }, 350);
    };

    const urlSub = Linking.addEventListener("url", ({ url: nextUrl }) => {
      if (redirectUrl && nextUrl.startsWith(redirectUrl)) {
        finish({ type: "success", url: nextUrl });
      }
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      const resumedToActive = previousState !== "active" && nextState === "active";
      previousState = nextState;

      if (!settled && resumedToActive) {
        scheduleCancel();
      }
    });

    const cleanup = () => {
      if (cancelTimer) {
        clearTimeout(cancelTimer);
        cancelTimer = null;
      }
      urlSub.remove();
      appStateSub.remove();
      if (pendingCleanup === cleanup) {
        pendingCleanup = null;
      }
    };

    pendingCleanup = cleanup;

    try {
      await Linking.openURL(url);
    } catch (error) {
      cleanup();
      reject(error);
      return;
    }
  });
}

export function maybeCompleteAuthSession(): BrowserAuthCompletionResult {
  return {
    type: "failed",
    message: "No embedded auth session to complete.",
  };
}
