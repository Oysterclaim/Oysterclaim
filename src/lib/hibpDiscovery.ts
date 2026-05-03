import { isSupabaseConfigured, supabase, supabaseAnonKeyForEdgeFunctions, supabaseProjectUrl } from "./supabase";
import { logWarn } from "./runtimeLogger";
import { replaceUserClaimCandidatesForSource } from "../storage/userClaimCandidates";
import { listUserWatchItemsForEmail } from "./watchItems";
import type {
  UserClaimCandidate,
  UserClaimCandidateEvidenceTier,
  UserClaimCandidateReasonCode,
  UserClaimCandidateTier,
  UserWatchItem,
} from "../types";

export type HIBPScanTrigger = "onboarding" | "profile_email_change" | "manual";

type TriggerHIBPScanArgs = {
  email: string;
  trigger: HIBPScanTrigger;
};

type TriggerHIBPScanResult =
  | {
      ok: true;
      data: Record<string, unknown> | null;
      mappedCandidates: UserClaimCandidate[];
      watchItems: UserWatchItem[];
      previewBreaches: HibpPreviewBreach[];
    }
  | { ok: false; skipped: true; reason: "missing_email" | "missing_user" }
  | { ok: false; skipped?: false; error: string };

type BackendClaimCandidateRow = {
  claim_id?: string | null;
  tier?: string | null;
  eligibility_score?: number | null;
  evidence_tier?: string | null;
  reasons?: Record<string, unknown> | null;
  signal_summary?: Record<string, unknown> | null;
  source_emails?: string[] | null;
  source_types?: string[] | null;
  is_hidden_in_your_claims?: boolean | null;
  is_hidden_in_browse?: boolean | null;
  last_evaluated_at?: string | null;
};

export type HibpPreviewBreach = {
  name: string;
  title: string;
  domain: string | null;
  breachDate: string | null;
};

type HIBPFunctionResponse = {
  transientMappedCandidates?: BackendClaimCandidateRow[] | null;
  transientWatchItems?: Record<string, unknown>[] | null;
  previewBreaches?: unknown;
};

function mapPreviewBreaches(value: unknown): HibpPreviewBreach[] {
  if (!Array.isArray(value)) return [];
  const out: HibpPreviewBreach[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const rec = row as Record<string, unknown>;
    const name = String(rec.name ?? "").trim();
    const title = String(rec.title ?? rec.name ?? "").trim();
    if (!title && !name) continue;
    const domainRaw = rec.domain;
    const domain =
      typeof domainRaw === "string" && domainRaw.trim()
        ? domainRaw.trim()
        : domainRaw === null
          ? null
          : null;
    const breachDateRaw = rec.breachDate;
    const breachDate =
      typeof breachDateRaw === "string" && breachDateRaw.trim() ? breachDateRaw.trim() : null;
    out.push({
      name: name || title,
      title: title || name,
      domain,
      breachDate,
    });
  }
  return out;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function ensureSessionUserId(): Promise<string> {
  if (!isSupabaseConfigured) return "";
  const {
    data: { session: existingSession },
  } = await supabase.auth.getSession();
  const existingUserId = String(existingSession?.user?.id ?? "").trim();
  if (existingUserId) return existingUserId;
  return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function extractTopSignals(reasons: Record<string, unknown> | null | undefined): Record<string, unknown>[] {
  if (!isRecord(reasons)) return [];
  const topSignals = reasons.top_signals;
  if (!Array.isArray(topSignals)) return [];
  return topSignals.filter(isRecord);
}

function isHibpCandidateRow(row: BackendClaimCandidateRow): boolean {
  const topSignals = extractTopSignals(row.reasons);
  return topSignals.some((signal) => {
    const sourceRef = String(signal.source_ref ?? "").trim().toLowerCase();
    if (sourceRef.startsWith("hibp:")) return true;
    const reason = isRecord(signal.reason) ? signal.reason : null;
    const source = String(reason?.source ?? "").trim().toLowerCase();
    const eventType = String(reason?.event_type ?? "").trim().toLowerCase();
    return source === "hibp" || eventType === "hibp_breach_match";
  });
}

function normalizeTier(value: unknown): UserClaimCandidateTier {
  const tier = String(value || "").trim().toLowerCase();
  if (tier === "confirmed" || tier === "likely" || tier === "watchlist") {
    return tier;
  }
  return "worth_checking";
}

function normalizeEvidenceTier(value: unknown): UserClaimCandidateEvidenceTier {
  const tier = String(value || "").trim();
  if (tier === "T0_unbacked" || tier === "T1_weak_inference" || tier === "T2_source_matched" || tier === "T3_multi_source") {
    return tier;
  }
  return "T1_weak_inference";
}

function deriveReasonCode(row: BackendClaimCandidateRow): UserClaimCandidateReasonCode {
  const topSignals = extractTopSignals(row.reasons);
  for (const signal of topSignals) {
    const reason = isRecord(signal.reason) ? signal.reason : null;
    const breachDomain = String(reason?.breach_domain ?? "").trim();
    const breachName = String(reason?.breach_name ?? "").trim();
    if (breachDomain) return "exact_domain_match";
    if (breachName) return "exact_hibp_name_match";
  }
  return "other";
}

function deriveReasonText(row: BackendClaimCandidateRow): string | undefined {
  const topSignals = extractTopSignals(row.reasons);
  for (const signal of topSignals) {
    const reason = isRecord(signal.reason) ? signal.reason : null;
    const evidenceSummary = String(reason?.evidence_summary ?? "").trim();
    if (evidenceSummary) return evidenceSummary;
    const breachName = String(reason?.breach_name ?? "").trim();
    if (breachName) return `Matched from ${breachName} breach data`;
  }
  return "Matched from breach data";
}

function mapBackendCandidateRow(row: BackendClaimCandidateRow): UserClaimCandidate | null {
  const claimId = String(row.claim_id ?? "").trim();
  if (!claimId) return null;
  const tier = normalizeTier(row.tier);
  if (tier === "worth_checking") return null;
  return {
    claim_id: claimId,
    source_type: "hibp_mapped",
    confidence_tier: tier,
    evidence_tier: normalizeEvidenceTier(row.evidence_tier),
    reason_code: deriveReasonCode(row),
    reason_text: deriveReasonText(row),
    source_emails: Array.isArray(row.source_emails) ? row.source_emails.map((value) => String(value || "").trim()).filter(Boolean) : [],
    is_hidden_in_your_claims: Boolean(row.is_hidden_in_your_claims),
    is_hidden_in_browse: Boolean(row.is_hidden_in_browse),
    created_at: String(row.last_evaluated_at ?? "").trim() || new Date().toISOString(),
    updated_at: String(row.last_evaluated_at ?? "").trim() || new Date().toISOString(),
  };
}

function mapBackendCandidateRows(rows: BackendClaimCandidateRow[] | null | undefined): UserClaimCandidate[] {
  return (Array.isArray(rows) ? rows : [])
    .map(mapBackendCandidateRow)
    .filter((candidate): candidate is UserClaimCandidate => Boolean(candidate));
}

function mapBackendWatchItems(rows: Record<string, unknown>[] | null | undefined): UserWatchItem[] {
  const out: UserWatchItem[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const watchKey = String(row.watch_key ?? "").trim();
    const breachName = String(row.breach_name ?? "").trim();
    if (!watchKey || !breachName) continue;
    const timestamp = String(row.last_checked_at ?? "").trim() || new Date().toISOString();
    out.push({
      id: watchKey,
      watch_key: watchKey,
      entity_key: String(row.entity_key ?? "").trim() || null,
      related_claim_id: String(row.related_claim_id ?? "").trim() || null,
      source_type: "hibp",
      status:
        row.status === "researching" || row.status === "claim_opened" || row.status === "no_active_path" || row.status === "dismissed"
          ? (row.status as UserWatchItem["status"])
          : "watching",
      breach_name: breachName,
      breach_domain: String(row.breach_domain ?? "").trim() || null,
      source_email: String(row.source_email ?? "").trim() || null,
      breach_date: String(row.breach_date ?? "").trim() || null,
      note: String(row.note ?? "").trim() || null,
      first_seen_at: timestamp,
      last_checked_at: timestamp,
      created_at: timestamp,
      updated_at: timestamp,
    });
  }
  return out;
}

export async function loadHibpMappedClaimCandidates(): Promise<UserClaimCandidate[]> {
  if (!isSupabaseConfigured) return [];
  const userId = await ensureSessionUserId();
  if (!userId) return [];

  const { data, error } = await supabase
    .from("user_claim_candidate_cards_v1")
    .select("claim_id,tier,eligibility_score,evidence_tier,reasons,signal_summary,source_emails,source_types,is_hidden_in_your_claims,is_hidden_in_browse,last_evaluated_at")
    .eq("user_id", userId)
    .limit(200);

  if (error) {
    throw new Error(error.message || "failed to load user claim candidates");
  }

  const rows = Array.isArray(data) ? (data as BackendClaimCandidateRow[]) : [];
  const mapped = rows
    .filter(isHibpCandidateRow)
    .map(mapBackendCandidateRow)
    .filter((candidate): candidate is UserClaimCandidate => Boolean(candidate));

  await replaceUserClaimCandidatesForSource("hibp_mapped", mapped);
  return mapped;
}

async function syncHibpMappedClaimCandidates(): Promise<void> {
  await loadHibpMappedClaimCandidates();
}

function unwrapInvokePayload(data: unknown): Record<string, unknown> | null {
  if (data == null) return null;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as unknown;
      return unwrapInvokePayload(parsed);
    } catch {
      return null;
    }
  }
  if (typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const inner = d.data;
  if (inner && typeof inner === "object" && !Array.isArray(inner)) {
    const innerRec = inner as Record<string, unknown>;
    if (
      "transientMappedCandidates" in innerRec ||
      "transientWatchItems" in innerRec ||
      "previewBreaches" in innerRec ||
      innerRec.ok === true ||
      innerRec.ok === false
    ) {
      return innerRec;
    }
  }
  return d;
}

async function postHibpBreachScan(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }
  const { data, error } = await supabase.functions.invoke("hibp-breach-scan", { body });
  let payload = unwrapInvokePayload(data);

  const hasPayloadShape = (p: Record<string, unknown> | null): boolean => {
    if (!p) return false;
    if (p.ok === false && typeof p.error === "string") return true;
    if (p.ok === true) return true;
    return (
      Array.isArray(p.transientMappedCandidates) ||
      Array.isArray(p.transientWatchItems) ||
      Array.isArray(p.previewBreaches) ||
      typeof p.scannedBreaches === "number"
    );
  };

  if (!error && hasPayloadShape(payload)) {
    if (payload!.ok === false && typeof payload!.error === "string") {
      throw new Error(payload!.error);
    }
    return payload!;
  }

  if (!isSupabaseConfigured) {
    if (error) throw new Error(error.message || "hibp scan failed");
    throw new Error("Breach scan returned no usable payload.");
  }

  logWarn(
    "[hibpDiscovery] functions.invoke missing payload; retrying with fetch",
    error?.message ?? "invoke returned empty shape",
  );

  const base = String(supabaseProjectUrl || "").replace(/\/+$/, "");
  const url = `${base}/functions/v1/hibp-breach-scan`;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const bearer = session?.access_token ?? supabaseAnonKeyForEdgeFunctions;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      apikey: supabaseAnonKeyForEdgeFunctions,
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  if (!res.ok) {
    const msg = typeof parsed.error === "string" ? parsed.error : text || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  if (parsed.ok === false && typeof parsed.error === "string") {
    throw new Error(parsed.error);
  }
  payload = unwrapInvokePayload(parsed) ?? parsed;
  if (!hasPayloadShape(payload)) {
    throw new Error("Breach scan returned no usable payload.");
  }
  return payload;
}

export async function triggerHIBPBreachScan(args: TriggerHIBPScanArgs): Promise<TriggerHIBPScanResult> {
  const email = normalizeEmail(args.email);
  if (!email) return { ok: false, skipped: true, reason: "missing_email" };

  const userId = await ensureSessionUserId();

  let payload: Record<string, unknown>;
  try {
    payload = await postHibpBreachScan({
      userId: userId || undefined,
      email,
      trigger: args.trigger,
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  const typed = payload as unknown as HIBPFunctionResponse;
  const transientCandidates = mapBackendCandidateRows(typed.transientMappedCandidates);
  const transientWatchItems = mapBackendWatchItems(typed.transientWatchItems);
  const previewBreaches = mapPreviewBreaches(typed.previewBreaches);

  let mappedCandidates: UserClaimCandidate[] = [];
  let watchItems: UserWatchItem[] = [];

  if (args.trigger === "manual") {
    mappedCandidates = transientCandidates;
    watchItems = transientWatchItems;
    if (userId && transientCandidates.length > 0) {
      void replaceUserClaimCandidatesForSource("hibp_mapped", transientCandidates);
    }
  } else if (userId) {
    try {
      mappedCandidates = await loadHibpMappedClaimCandidates();
      watchItems = await listUserWatchItemsForEmail(email);
    } catch (syncError) {
      logWarn(
        "[hibpDiscovery] candidate/watch sync failed",
        syncError instanceof Error ? syncError.message : String(syncError),
      );
    }
    if (mappedCandidates.length === 0 && transientCandidates.length > 0) {
      mappedCandidates = transientCandidates;
      void replaceUserClaimCandidatesForSource("hibp_mapped", transientCandidates);
    }
    if (watchItems.length === 0 && transientWatchItems.length > 0) {
      watchItems = transientWatchItems;
    }
  } else {
    mappedCandidates = transientCandidates;
    watchItems = transientWatchItems;
  }

  return {
    ok: true,
    data: payload,
    mappedCandidates,
    watchItems,
    previewBreaches,
  };
}
