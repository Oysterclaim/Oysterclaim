import { useEffect, useRef } from "react";
import { triggerEmailDiscoveryScan } from "../lib/emailDiscovery";
import { emitAppEvent } from "../lib/appEvents";
import { getDueHibpRetries, isHibpRateLimitedError, clearHibpRetry } from "../lib/hibpRetryQueue";

const RECOVERY_POLL_MS = 60 * 1000;

type Args = {
  enabled: boolean;
};

export function useHibpRateLimitRecovery({ enabled }: Args) {
  const runningRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function runRecoveryPass() {
      if (cancelled || runningRef.current) return;
      runningRef.current = true;
      try {
        const dueRetries = await getDueHibpRetries();
        for (const retry of dueRetries) {
          if (cancelled) return;
          const result = await triggerEmailDiscoveryScan({
            email: retry.email,
            trigger: "manual",
          });
          const hibpStatus = result.providerStatuses.find((status) => status.provider === "hibp") ?? null;
          if (hibpStatus?.ok) {
            await emitAppEvent("hibp_rate_limit_retry_succeeded", {
              properties: { email_hash_hint: retry.email.slice(0, 3), attempts: retry.attempts },
            });
            continue;
          }

          const error = !hibpStatus?.ok ? String(hibpStatus?.error ?? "") : "";
          if (!isHibpRateLimitedError(error)) {
            await clearHibpRetry(retry.email);
            await emitAppEvent("hibp_rate_limit_retry_failed_non_retryable", {
              properties: {
                email_hash_hint: retry.email.slice(0, 3),
                attempts: retry.attempts,
                error,
              },
            });
          }
        }
      } finally {
        runningRef.current = false;
      }
    }

    void runRecoveryPass();
    const interval = setInterval(() => {
      void runRecoveryPass();
    }, RECOVERY_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled]);
}
