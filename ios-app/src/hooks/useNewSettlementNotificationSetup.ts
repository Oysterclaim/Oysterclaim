import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { useAuth } from "../contexts/AuthContext";
import { emitAppEvent } from "../lib/appEvents";
import {
  subscribeToNewSettlementNotificationOpenEvents,
  syncOnboardingBrandPreferences,
  upsertCurrentPushSubscription,
} from "../lib/newSettlementNotifications";

const RESYNC_INTERVAL_MS = 1000 * 60 * 60 * 12;

type UseNewSettlementNotificationSetupArgs = {
  enabled: boolean;
  onOpenClaimId?: (claimId: string) => void;
};

export function useNewSettlementNotificationSetup({ enabled, onOpenClaimId }: UseNewSettlementNotificationSetupArgs) {
  const { session } = useAuth();
  const hasBootstrappedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!enabled) return;
    const userId = String(session?.user?.id ?? "").trim();
    if (!userId) return;

    let cancelled = false;

    async function syncOnce() {
      if (cancelled) return;

      const brandResult = await syncOnboardingBrandPreferences();
      if (!brandResult.ok && !brandResult.skipped) {
        void emitAppEvent("new_settlement_brand_preferences_sync_failed", {
          properties: { error: brandResult.error },
        });
      }

      const pushResult = await upsertCurrentPushSubscription();
      if (!pushResult.ok && !pushResult.skipped) {
        void emitAppEvent("new_settlement_push_subscription_sync_failed", {
          properties: { error: pushResult.error },
        });
      }
    }

    if (!hasBootstrappedRef.current) {
      hasBootstrappedRef.current = true;
      void syncOnce();
    } else {
      void syncOnce();
    }

    const interval = setInterval(() => {
      void syncOnce();
    }, RESYNC_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, session?.user?.id]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    if (!enabled) return;
    return subscribeToNewSettlementNotificationOpenEvents(onOpenClaimId);
  }, [enabled, onOpenClaimId]);
}
