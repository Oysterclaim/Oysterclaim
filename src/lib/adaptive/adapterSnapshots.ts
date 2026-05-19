import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "../cryptoUuid";
import { isSupabaseConfigured, supabase } from "../supabase";

const STORAGE_KEY = "claimly_adapter_form_snapshots_v1";
const MAX_STORED_SNAPSHOTS = 200;
const MAX_FIELDS = 260;
const MAX_ACTIONS = 140;
const MAX_TEXT = 180;
const MAX_OPTIONS = 24;

type JsonRecord = Record<string, unknown>;

type SnapshotSummary = {
  forms: number;
  fields: number;
  actions: number;
};

type SanitizedFieldOption = {
  option_value: string;
  option_text: string;
};

type SanitizedFieldCandidate = {
  tag: string;
  type: string;
  selector: string;
  name: string;
  id: string;
  placeholder: string;
  label: string;
  required: boolean;
  visible: boolean;
  autocomplete: string;
  options: SanitizedFieldOption[];
};

type SanitizedActionCandidate = {
  tag: string;
  selector: string;
  text: string;
  href: string;
  visible: boolean;
};

export type StoredAdapterSnapshot = {
  id: string;
  created_at: string;
  user_id: string | null;
  session_id: string;
  claim_id: string;
  adapter_version: string;
  step_id: string | null;
  signature: string;
  snapshot_kind: "structural";
  url: string | null;
  host: string | null;
  path: string | null;
  title: string;
  summary: SnapshotSummary;
  payload: {
    captured_at: string;
    field_candidates: SanitizedFieldCandidate[];
    action_candidates: SanitizedActionCandidate[];
  };
};

export type PersistAdapterSnapshotInput = {
  sessionId: string;
  claimId: string;
  adapterVersion: string;
  stepId?: string | null;
  signature: string;
  rawPayload: unknown;
  currentUrl?: string | null;
};

export type PersistAdapterSnapshotResult = {
  saved: boolean;
  duplicate: boolean;
  snapshot?: StoredAdapterSnapshot;
  reason?: string;
};

function clip(value: unknown, maxLen: number = MAX_TEXT): string {
  return String(value == null ? "" : value)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function toRecord(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as JsonRecord;
}

function toBoolean(value: unknown): boolean {
  return value === true;
}

function toNumber(value: unknown, fallback: number = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function sanitizeUrl(rawUrl: string | null | undefined): {
  url: string | null;
  host: string | null;
  path: string | null;
} {
  const value = clip(rawUrl, 900);
  if (!value) return { url: null, host: null, path: null };
  try {
    const parsed = new URL(value);
    return {
      url: `${parsed.origin}${parsed.pathname}`,
      host: parsed.hostname.toLowerCase(),
      path: parsed.pathname || null,
    };
  } catch {
    return { url: null, host: null, path: null };
  }
}

function sanitizeFieldOption(raw: unknown): SanitizedFieldOption {
  const rec = toRecord(raw);
  return {
    option_value: clip(rec.value, 80),
    option_text: clip(rec.text, 80),
  };
}

function sanitizeFieldCandidate(raw: unknown): SanitizedFieldCandidate {
  const rec = toRecord(raw);
  const optionsRaw = Array.isArray(rec.options) ? rec.options : [];
  const options: SanitizedFieldOption[] = [];
  for (const option of optionsRaw.slice(0, MAX_OPTIONS)) {
    options.push(sanitizeFieldOption(option));
  }

  return {
    tag: clip(rec.tag, 24),
    type: clip(rec.type, 32),
    selector: clip(rec.selector, 280),
    name: clip(rec.name, 120),
    id: clip(rec.id, 120),
    placeholder: clip(rec.placeholder, 180),
    label: clip(rec.label, 180),
    required: toBoolean(rec.required),
    visible: toBoolean(rec.visible),
    autocomplete: clip(rec.autocomplete, 80),
    options,
  };
}

function sanitizeActionCandidate(raw: unknown): SanitizedActionCandidate {
  const rec = toRecord(raw);
  const hrefRaw = clip(rec.href, 420);
  const hrefSanitized = sanitizeUrl(hrefRaw).url ?? "";
  return {
    tag: clip(rec.tag, 24),
    selector: clip(rec.selector, 280),
    text: clip(rec.text, 180),
    href: hrefSanitized,
    visible: toBoolean(rec.visible),
  };
}

function ensureSummary(
  rawSummary: unknown,
  fallbackFields: number,
  fallbackActions: number,
): SnapshotSummary {
  const rec = toRecord(rawSummary);
  return {
    forms: toNumber(rec.forms, 0),
    fields: toNumber(rec.fields, fallbackFields),
    actions: toNumber(rec.actions, fallbackActions),
  };
}

function buildSanitizedSnapshot(input: PersistAdapterSnapshotInput): StoredAdapterSnapshot | null {
  const payloadRec = toRecord(input.rawPayload);

  const sanitizedUrl = sanitizeUrl(
    clip(payloadRec.url, 900) || clip(input.currentUrl, 900) || null,
  );

  const rawFields = Array.isArray(payloadRec.field_candidates) ? payloadRec.field_candidates : [];
  const rawActions = Array.isArray(payloadRec.action_candidates)
    ? payloadRec.action_candidates
    : [];

  const fieldCandidates: SanitizedFieldCandidate[] = [];
  for (const item of rawFields.slice(0, MAX_FIELDS)) {
    fieldCandidates.push(sanitizeFieldCandidate(item));
  }

  const actionCandidates: SanitizedActionCandidate[] = [];
  for (const item of rawActions.slice(0, MAX_ACTIONS)) {
    actionCandidates.push(sanitizeActionCandidate(item));
  }

  if (fieldCandidates.length === 0 && actionCandidates.length === 0) return null;

  const summary = ensureSummary(
    payloadRec.summary,
    fieldCandidates.length,
    actionCandidates.length,
  );
  const signature = clip(input.signature, 720);
  if (!signature) return null;

  const sessionId = clip(input.sessionId, 96);
  const claimId = clip(input.claimId, 120);
  const adapterVersion = clip(input.adapterVersion, 64);
  if (!sessionId || !claimId || !adapterVersion) return null;

  const createdAt = new Date().toISOString();
  return {
    id: `${input.sessionId}:${Date.now()}:${randomUUID()}`,
    created_at: createdAt,
    user_id: null,
    session_id: sessionId,
    claim_id: claimId,
    adapter_version: adapterVersion,
    step_id: input.stepId ? clip(input.stepId, 120) : null,
    signature,
    snapshot_kind: "structural",
    url: sanitizedUrl.url,
    host: sanitizedUrl.host,
    path: sanitizedUrl.path,
    title: clip(payloadRec.title, 220),
    summary,
    payload: {
      captured_at: clip(payloadRec.captured_at, 64) || createdAt,
      field_candidates: fieldCandidates,
      action_candidates: actionCandidates,
    },
  };
}

async function readStoredSnapshots(): Promise<StoredAdapterSnapshot[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: StoredAdapterSnapshot[] = [];
    for (const item of parsed) {
      const rec = toRecord(item);
      const signature = clip(rec.signature, 720);
      const sessionId = clip(rec.session_id, 96);
      const claimId = clip(rec.claim_id, 120);
      const adapterVersion = clip(rec.adapter_version, 64);
      if (!signature || !sessionId || !claimId || !adapterVersion) continue;
      out.push(rec as unknown as StoredAdapterSnapshot);
    }
    return out;
  } catch {
    return [];
  }
}

async function writeStoredSnapshots(items: StoredAdapterSnapshot[]): Promise<void> {
  try {
    if (!items.length) {
      await AsyncStorage.removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-MAX_STORED_SNAPSHOTS)));
  } catch {
    // Ignore storage failures.
  }
}

async function uploadSnapshot(snapshot: StoredAdapterSnapshot): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const { data: authData } = await supabase.auth.getUser();
    const userId = authData.user?.id ?? null;
    if (!userId) return;

    snapshot.user_id = userId;

    const { error } = await supabase.from("adapter_form_snapshots").insert({
      user_id: userId,
      session_id: snapshot.session_id,
      claim_id: snapshot.claim_id,
      adapter_version: snapshot.adapter_version,
      step_id: snapshot.step_id,
      signature: snapshot.signature,
      snapshot_kind: snapshot.snapshot_kind,
      url: snapshot.url,
      host: snapshot.host,
      path: snapshot.path,
      title: snapshot.title,
      summary: snapshot.summary,
      payload: snapshot.payload,
    });

    if (error) throw error;
  } catch {
    // Best effort only.
  }
}

export async function persistAdapterSnapshot(
  input: PersistAdapterSnapshotInput,
): Promise<PersistAdapterSnapshotResult> {
  const snapshot = buildSanitizedSnapshot(input);
  if (!snapshot) {
    return { saved: false, duplicate: false, reason: "invalid_or_empty_snapshot" };
  }

  const existing = await readStoredSnapshots();
  const duplicate = existing.some(
    (item) => item.session_id === snapshot.session_id && item.signature === snapshot.signature,
  );
  if (duplicate) {
    return { saved: false, duplicate: true, snapshot };
  }

  existing.push(snapshot);
  await writeStoredSnapshots(existing);
  void uploadSnapshot(snapshot);

  return { saved: true, duplicate: false, snapshot };
}

export async function listStoredAdapterSnapshots(): Promise<StoredAdapterSnapshot[]> {
  return readStoredSnapshots();
}
