import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef } from "react";
import { useAuth } from "../contexts/AuthContext";
import { emitAppEvent } from "../lib/appEvents";
import { ENABLE_GMAIL_SECRET_IMPORT } from "../lib/featureFlags";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { buildSecretDisplayHint, canonicalizeSecretType, storeSecret } from "../storage/vault";

const IMPORTED_IDS_KEY = "claimly_gmail_secret_imported_v1";
const MAX_TRACKED_IDS = 1500;
const POLL_INTERVAL_MS = 45_000;

type GmailExtractedSecretRow = {
  id?: string | null;
  claim_id?: string | null;
  secret_type?: string | null;
  secret_value?: string | null;
  last_seen_at?: string | null;
};

function normalizeImportedIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  } catch {
    return [];
  }
}

function trimTrackedIds(ids: Set<string>): Set<string> {
  if (ids.size <= MAX_TRACKED_IDS) return ids;
  const tail = Array.from(ids).slice(-MAX_TRACKED_IDS);
  return new Set(tail);
}

export function useGmailExtractedSecrets({ enabled }: { enabled: boolean }) {
  const { session } = useAuth();
  const importedIdsRef = useRef<Set<string>>(new Set());
  const importedLoadedRef = useRef(false);
  const syncingRef = useRef(false);

  useEffect(() => {
    if (!enabled || !ENABLE_GMAIL_SECRET_IMPORT) return;
    const userId = String(session?.user?.id ?? "").trim();
    if (!userId) return;

    let cancelled = false;

    async function loadImportedIds() {
      if (importedLoadedRef.current) return;
      importedLoadedRef.current = true;
      const raw = await AsyncStorage.getItem(IMPORTED_IDS_KEY);
      importedIdsRef.current = new Set(normalizeImportedIds(raw));
    }

    async function saveImportedIds() {
      importedIdsRef.current = trimTrackedIds(importedIdsRef.current);
      await AsyncStorage.setItem(IMPORTED_IDS_KEY, JSON.stringify(Array.from(importedIdsRef.current)));
    }

    async function syncOnce() {
      if (cancelled || syncingRef.current) return;
      syncingRef.current = true;
      try {
        await loadImportedIds();
        if (!isSupabaseConfigured) return;
        const { data, error } = await supabase
          .from("gmail_extracted_claim_secrets")
          .select("id,claim_id,secret_type,secret_value,last_seen_at")
          .eq("user_id", userId)
          .order("last_seen_at", { ascending: false })
          .limit(250);

        if (error) {
          void emitAppEvent("gmail_extracted_secret_sync_failed", {
            properties: { error: error.message },
          });
          return;
        }

        let importedCount = 0;
        for (const row of (data ?? []) as GmailExtractedSecretRow[]) {
          if (cancelled) return;

          const id = String(row.id ?? "").trim();
          if (!id || importedIdsRef.current.has(id)) continue;

          const claimId = String(row.claim_id ?? "").trim();
          const secretValue = String(row.secret_value ?? "").trim();
          const rawSecretType = String(row.secret_type ?? "").trim();
          if (!claimId || !secretValue || !rawSecretType) continue;

          const secretType = canonicalizeSecretType(rawSecretType);
          if (secretType !== "claim_id" && secretType !== "pin") continue;

          await storeSecret(secretType, secretValue, buildSecretDisplayHint(secretValue), { claimId });
          importedIdsRef.current.add(id);
          importedCount += 1;
        }

        if (importedCount > 0) {
          await saveImportedIds();
          void emitAppEvent("gmail_extracted_secret_imported", {
            properties: { imported_count: importedCount },
          });
        }
      } catch (err) {
        void emitAppEvent("gmail_extracted_secret_sync_failed", {
          properties: {
            error: err instanceof Error ? err.message : String(err),
          },
        });
      } finally {
        syncingRef.current = false;
      }
    }

    void syncOnce();
    const interval = setInterval(() => {
      void syncOnce();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, session?.user?.id]);
}
