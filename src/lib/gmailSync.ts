import { isSupabaseConfigured, supabase } from "./supabase";

export type TriggerGmailSyncTrigger = "gmail_connected" | "manual";

type TriggerGmailSyncArgs = {
  lookbackHours?: number;
  trigger: TriggerGmailSyncTrigger;
};

type TriggerGmailSyncResult =
  | {
      ok: true;
      scanned: number;
      matched: number;
      inserted: number;
      updated: number;
      unknown: number;
      signalsUpserted?: number;
      purchaseEventsUpserted?: number;
      purchaseMatchSignalsUpserted?: number;
      extractedSecretsUpserted?: number;
    }
  | {
      ok: false;
      error: string;
    };

export async function triggerGmailSync(args: TriggerGmailSyncArgs): Promise<TriggerGmailSyncResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const lookbackHours = Number.isFinite(Number(args.lookbackHours)) ? Math.max(1, Number(args.lookbackHours)) : 24;
  let data: unknown;
  let error: { message?: string } | null;
  try {
    const result = await supabase.functions.invoke("gmail-sync-user", {
      body: {
        lookbackHours,
        trigger: args.trigger,
      },
    });
    data = result.data;
    error = result.error;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "gmail sync failed",
    };
  }

  if (error) {
    return { ok: false, error: error.message || "gmail sync failed" };
  }

  const payload = (data ?? {}) as Record<string, unknown>;
  if (payload.ok === false) {
    return {
      ok: false,
      error: String(payload.error ?? "gmail sync failed"),
    };
  }

  return {
    ok: true,
    scanned: Number(payload.scanned ?? 0) || 0,
    matched: Number(payload.matched ?? 0) || 0,
    inserted: Number(payload.inserted ?? 0) || 0,
    updated: Number(payload.updated ?? 0) || 0,
    unknown: Number(payload.unknown ?? 0) || 0,
    signalsUpserted: Number(payload.signalsUpserted ?? 0) || 0,
    purchaseEventsUpserted: Number(payload.purchaseEventsUpserted ?? 0) || 0,
    purchaseMatchSignalsUpserted: Number(payload.purchaseMatchSignalsUpserted ?? 0) || 0,
    extractedSecretsUpserted: Number(payload.extractedSecretsUpserted ?? 0) || 0,
  };
}
