import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveCanonicalClaimId } from "../lib/claimIdAliases";
import type {
  UserClaimCandidate,
  UserClaimCandidateEvidenceTier,
  UserClaimCandidateReasonCode,
  UserClaimCandidateSource,
  UserClaimCandidateTier,
} from "../types";

const USER_CLAIM_CANDIDATES_KEY = "claimly_user_claim_candidates_v1";

const VALID_SOURCES = new Set<UserClaimCandidateSource>([
  "hibp_mapped",
  "courtlistener_inferred",
  "onboarding_brand",
  "gmail_notice",
]);

const VALID_TIERS = new Set<UserClaimCandidateTier>(["confirmed", "likely", "worth_checking", "watchlist"]);

const VALID_REASON_CODES = new Set<UserClaimCandidateReasonCode>([
  "exact_hibp_name_match",
  "exact_domain_match",
  "legal_entity_match",
  "court_case_linked",
  "region_match",
  "brand_selected",
  "gmail_notice_detected",
  "other",
]);

const VALID_EVIDENCE_TIERS = new Set<UserClaimCandidateEvidenceTier>([
  "T0_unbacked",
  "T1_weak_inference",
  "T2_source_matched",
  "T3_multi_source",
]);

function normalizeClaimId(value: unknown): string {
  return String(value || "").trim();
}

function normalizeTimestamp(value: unknown, fallback: string): string {
  const text = String(value || "").trim();
  if (!text) return fallback;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toISOString();
}

function normalizeSource(value: unknown): UserClaimCandidateSource {
  const text = String(value || "").trim() as UserClaimCandidateSource;
  return VALID_SOURCES.has(text) ? text : "hibp_mapped";
}

function normalizeTier(value: unknown): UserClaimCandidateTier {
  const text = String(value || "").trim() as UserClaimCandidateTier;
  return VALID_TIERS.has(text) ? text : "worth_checking";
}

function normalizeReasonCode(value: unknown): UserClaimCandidateReasonCode {
  const text = String(value || "").trim() as UserClaimCandidateReasonCode;
  return VALID_REASON_CODES.has(text) ? text : "other";
}

function normalizeEvidenceTier(value: unknown): UserClaimCandidateEvidenceTier {
  const text = String(value || "").trim() as UserClaimCandidateEvidenceTier;
  return VALID_EVIDENCE_TIERS.has(text) ? text : "T1_weak_inference";
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || "").trim()).filter(Boolean);
}

function normalizeCandidate(value: unknown): UserClaimCandidate | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<UserClaimCandidate>;
  const claimId = resolveCanonicalClaimId(normalizeClaimId(raw.claim_id));
  if (!claimId) return null;
  const now = new Date().toISOString();
  const reasonText = String(raw.reason_text || "").trim();
  return {
    claim_id: claimId,
    source_type: normalizeSource(raw.source_type),
    confidence_tier: normalizeTier(raw.confidence_tier),
    evidence_tier: normalizeEvidenceTier(raw.evidence_tier),
    reason_code: normalizeReasonCode(raw.reason_code),
    reason_text: reasonText || undefined,
    is_hidden_in_your_claims: Boolean(raw.is_hidden_in_your_claims),
    is_hidden_in_browse: Boolean(raw.is_hidden_in_browse),
    source_emails: normalizeStringList(raw.source_emails),
    created_at: normalizeTimestamp(raw.created_at, now),
    updated_at: normalizeTimestamp(raw.updated_at, now),
  };
}

function normalizeCandidateList(values: unknown): UserClaimCandidate[] {
  if (!Array.isArray(values)) return [];
  const out: UserClaimCandidate[] = [];
  for (const value of values) {
    const candidate = normalizeCandidate(value);
    if (!candidate) continue;
    const existingIndex = out.findIndex((item) => item.claim_id === candidate.claim_id);
    if (existingIndex >= 0) {
      out[existingIndex] = candidate;
    } else {
      out.push(candidate);
    }
  }
  return out;
}

async function writeCandidates(candidates: UserClaimCandidate[]): Promise<void> {
  await AsyncStorage.setItem(USER_CLAIM_CANDIDATES_KEY, JSON.stringify(candidates));
}

export async function readUserClaimCandidates(): Promise<UserClaimCandidate[]> {
  const raw = await AsyncStorage.getItem(USER_CLAIM_CANDIDATES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    const list = normalizeCandidateList(parsed);
    const needsPersist =
      Array.isArray(parsed) &&
      (parsed.length !== list.length ||
        parsed.some((row: unknown) => {
          if (!row || typeof row !== "object" || !("claim_id" in row)) return false;
          const id = String((row as { claim_id?: unknown }).claim_id || "").trim();
          return Boolean(id) && resolveCanonicalClaimId(id) !== id;
        }));
    if (needsPersist) {
      await writeCandidates(list);
    }
    return list;
  } catch {
    return [];
  }
}

export async function upsertUserClaimCandidates(values: UserClaimCandidate[]): Promise<UserClaimCandidate[]> {
  const existing = await readUserClaimCandidates();
  const merged = [...existing];
  const now = new Date().toISOString();

  for (const value of values) {
    const normalized = normalizeCandidate(value);
    if (!normalized) continue;
    const next: UserClaimCandidate = {
      ...normalized,
      created_at: normalized.created_at || now,
      updated_at: now,
    };
    const existingIndex = merged.findIndex((item) => item.claim_id === next.claim_id);
    if (existingIndex >= 0) {
      merged[existingIndex] = {
        ...merged[existingIndex],
        ...next,
        created_at: merged[existingIndex].created_at || next.created_at,
        updated_at: now,
      };
    } else {
      merged.push(next);
    }
  }

  await writeCandidates(merged);
  return merged;
}

export async function replaceUserClaimCandidatesForSource(
  sourceType: UserClaimCandidateSource,
  values: UserClaimCandidate[],
): Promise<UserClaimCandidate[]> {
  const existing = await readUserClaimCandidates();
  const now = new Date().toISOString();
  const preserved = existing.filter((candidate) => candidate.source_type !== sourceType);
  const previousByClaimId = new Map(
    existing
      .filter((candidate) => candidate.source_type === sourceType)
      .map((candidate) => [candidate.claim_id, candidate] as const),
  );

  const nextSourceCandidates: UserClaimCandidate[] = [];
  for (const value of values) {
    const normalized = normalizeCandidate(value);
    if (!normalized) continue;
    const previous = previousByClaimId.get(normalized.claim_id);
    nextSourceCandidates.push({
      ...normalized,
      source_type: sourceType,
      is_hidden_in_your_claims: previous?.is_hidden_in_your_claims ?? normalized.is_hidden_in_your_claims ?? false,
      is_hidden_in_browse: previous?.is_hidden_in_browse ?? normalized.is_hidden_in_browse ?? false,
      created_at: previous?.created_at || normalized.created_at || now,
      updated_at: now,
    });
  }

  const merged = [...preserved, ...nextSourceCandidates];
  await writeCandidates(merged);
  return merged;
}

export async function setUserClaimCandidateHiddenInYourClaims(claimId: string, hidden: boolean): Promise<void> {
  const id = normalizeClaimId(claimId);
  if (!id) return;
  const existing = await readUserClaimCandidates();
  const now = new Date().toISOString();
  const next = existing.map((candidate) =>
    candidate.claim_id === id
      ? {
          ...candidate,
          is_hidden_in_your_claims: hidden,
          updated_at: now,
        }
      : candidate,
  );
  await writeCandidates(next);
}

export async function removeUserClaimCandidate(claimId: string): Promise<void> {
  const id = resolveCanonicalClaimId(normalizeClaimId(claimId));
  if (!id) return;
  const existing = await readUserClaimCandidates();
  const next = existing.filter((candidate) => candidate.claim_id !== id);
  await writeCandidates(next);
}
