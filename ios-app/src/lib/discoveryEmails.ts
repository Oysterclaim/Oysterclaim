import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
import { isFailedEmailDiscoveryProviderStatus, triggerEmailDiscoveryScan } from "./emailDiscovery";

export type DiscoveryEmailRecord = {
  id: string;
  email_normalized: string;
  is_primary: boolean;
  is_verified: boolean;
  status: "active" | "removed";
  source: "onboarding" | "manual" | "gmail" | "imported";
  first_seen_at: string;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
};

const LOCAL_DISCOVERY_EMAILS_KEY = "claimly.discoveryEmails.v1";
const MAX_ACTIVE_DISCOVERY_EMAILS = 3;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildLocalId(email: string): string {
  return `local:${normalizeEmail(email)}`;
}

function humanizeDiscoveryEmailError(message: string): string {
  const normalized = String(message || "").trim().toLowerCase();
  if (!normalized) return "Couldn't update discovery email.";
  if (normalized.includes("anonymous sign") || normalized.includes("anonymous") || normalized.includes("session")) {
    return "Couldn't add that email right now. Try again in a moment.";
  }
  return message;
}

function getHibpFailure(
  statuses: Awaited<ReturnType<typeof triggerEmailDiscoveryScan>>["providerStatuses"],
): { reason?: string; error?: string } | null {
  for (const status of statuses) {
    if (status.provider === "hibp" && isFailedEmailDiscoveryProviderStatus(status) && !status.skipped) {
      return status;
    }
  }
  return null;
}

async function getCurrentSessionUserId(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return String(session?.user?.id ?? "").trim();
}

async function readLocalDiscoveryEmails(): Promise<DiscoveryEmailRecord[]> {
  const raw = await AsyncStorage.getItem(LOCAL_DISCOVERY_EMAILS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiscoveryEmailRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeLocalDiscoveryEmails(items: DiscoveryEmailRecord[]): Promise<void> {
  await AsyncStorage.setItem(LOCAL_DISCOVERY_EMAILS_KEY, JSON.stringify(items));
}

function mergeDiscoveryEmails(localItems: DiscoveryEmailRecord[], remoteItems: DiscoveryEmailRecord[]): DiscoveryEmailRecord[] {
  const byEmail = new Map<string, DiscoveryEmailRecord>();
  for (const item of [...localItems, ...remoteItems]) {
    const key = normalizeEmail(item.email_normalized);
    const existing = byEmail.get(key);
    if (!existing) {
      byEmail.set(key, { ...item, email_normalized: key });
      continue;
    }
    byEmail.set(key, {
      ...existing,
      ...item,
      email_normalized: key,
      // Primary is a single-choice flag; we reconcile after merge.
      is_primary: Boolean(existing.is_primary || item.is_primary),
      is_verified: existing.is_verified || item.is_verified,
      last_scanned_at: item.last_scanned_at ?? existing.last_scanned_at,
      updated_at: item.updated_at || existing.updated_at,
    });
  }
  return enforceSinglePrimary(
    Array.from(byEmail.values()).sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return a.created_at.localeCompare(b.created_at);
    }),
  );
}

function enforceSinglePrimary(items: DiscoveryEmailRecord[]): DiscoveryEmailRecord[] {
  const next = items.map((item) => ({ ...item }));
  const active = next.filter((item) => item.status === "active");
  if (active.length === 0) return next;

  // Pick the first active item as primary preference:
  // - prefer an already-primary record
  // - otherwise prefer earliest created
  const preferred = [...active].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return a.created_at.localeCompare(b.created_at);
  })[0];

  for (const item of next) {
    if (item.status !== "active") {
      item.is_primary = false;
      continue;
    }
    item.is_primary = item.email_normalized === preferred.email_normalized;
  }
  return next;
}

function upsertLocalDiscoveryEmail(
  items: DiscoveryEmailRecord[],
  email: string,
  options?: Partial<Pick<DiscoveryEmailRecord, "status" | "is_primary" | "last_scanned_at" | "updated_at">>,
): DiscoveryEmailRecord[] {
  const normalized = normalizeEmail(email);
  const nowIso = options?.updated_at ?? new Date().toISOString();
  const next = [...items];
  const index = next.findIndex((item) => normalizeEmail(item.email_normalized) === normalized);
  if (index >= 0) {
    next[index] = {
      ...next[index],
      email_normalized: normalized,
      status: options?.status ?? next[index].status,
      is_primary: options?.is_primary ?? next[index].is_primary,
      last_scanned_at: options?.last_scanned_at ?? next[index].last_scanned_at,
      updated_at: nowIso,
    };
    return enforceSinglePrimary(next);
  }

  const hasPrimary = next.some((item) => item.status === "active" && item.is_primary);
  next.push({
    id: buildLocalId(normalized),
    email_normalized: normalized,
    is_primary: options?.is_primary ?? !hasPrimary,
    is_verified: false,
    status: options?.status ?? "active",
    source: "manual",
    first_seen_at: nowIso,
    last_scanned_at: options?.last_scanned_at ?? null,
    created_at: nowIso,
    updated_at: nowIso,
  });
  return enforceSinglePrimary(next);
}

async function fetchRemoteDiscoveryEmails(userId: string): Promise<DiscoveryEmailRecord[]> {
  const { data, error } = await supabase
    .from("user_discovery_emails")
    .select("id,email_normalized,is_primary,is_verified,status,source,first_seen_at,last_scanned_at,created_at,updated_at")
    .eq("user_id", userId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(humanizeDiscoveryEmailError(error.message || "Could not load discovery emails."));
  }

  return Array.isArray(data) ? (data as DiscoveryEmailRecord[]) : [];
}

async function syncRemoteDiscoveryEmail(userId: string, email: string, isPrimary?: boolean): Promise<void> {
  const normalized = normalizeEmail(email);
  const { error } = await supabase
    .from("user_discovery_emails")
    .upsert(
      {
        user_id: userId,
        email_normalized: normalized,
        is_primary: isPrimary,
        status: "active",
        source: "manual",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,email_normalized" },
    );

  if (error) {
    throw new Error(humanizeDiscoveryEmailError(error.message || "Could not save discovery email."));
  }
}

export async function listDiscoveryEmails(): Promise<DiscoveryEmailRecord[]> {
  const localItems = await readLocalDiscoveryEmails();
  const userId = await getCurrentSessionUserId();
  if (!userId) return enforceSinglePrimary(localItems).filter((item) => item.status === "active");

  const remoteItems = await fetchRemoteDiscoveryEmails(userId);
  const merged = mergeDiscoveryEmails(localItems, remoteItems);
  await writeLocalDiscoveryEmails(merged);
  return merged.filter((item) => item.status === "active");
}

export async function addDiscoveryEmail(email: string): Promise<DiscoveryEmailRecord[]> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new Error("Enter an email address.");
  }

  const localItems = await readLocalDiscoveryEmails();
  const existingActive = localItems.some(
    (item) => item.status === "active" && normalizeEmail(item.email_normalized) === normalized,
  );
  const activeCount = localItems.filter((item) => item.status === "active").length;
  if (!existingActive && activeCount >= MAX_ACTIVE_DISCOVERY_EMAILS) {
    throw new Error(`You can only add up to ${MAX_ACTIVE_DISCOVERY_EMAILS} discovery emails.`);
  }

  const nextLocalItems = upsertLocalDiscoveryEmail(localItems, normalized);
  await writeLocalDiscoveryEmails(nextLocalItems);

  const userId = await getCurrentSessionUserId();
  if (userId) {
    const primaryItem = nextLocalItems.find((item) => item.status === "active" && item.is_primary);
    await syncRemoteDiscoveryEmail(userId, normalized, primaryItem?.email_normalized === normalized ? true : undefined);
  }

  const scanResult = await triggerEmailDiscoveryScan({ email: normalized, trigger: "manual" });
  if (!scanResult.ok) {
    const blockingFailure = getHibpFailure(scanResult.providerStatuses);
    if (blockingFailure?.reason === "rate_limited") {
      return nextLocalItems.filter((item) => item.status === "active");
    }
    if (blockingFailure && blockingFailure.error) {
      throw new Error(humanizeDiscoveryEmailError(blockingFailure.error));
    }
  }

  const scannedItems = upsertLocalDiscoveryEmail(await readLocalDiscoveryEmails(), normalized, {
    last_scanned_at: new Date().toISOString(),
  });
  await writeLocalDiscoveryEmails(scannedItems);
  return scannedItems.filter((item) => item.status === "active");
}

export async function rescanDiscoveryEmail(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new Error("Missing email.");
  }

  const scanResult = await triggerEmailDiscoveryScan({ email: normalized, trigger: "manual" });
  if (!scanResult.ok) {
    const blockingFailure = getHibpFailure(scanResult.providerStatuses);
    if (blockingFailure?.reason === "rate_limited") {
      return;
    }
    if (blockingFailure && blockingFailure.error) {
      throw new Error(humanizeDiscoveryEmailError(blockingFailure.error));
    }
  }

  const next = upsertLocalDiscoveryEmail(await readLocalDiscoveryEmails(), normalized, {
    last_scanned_at: new Date().toISOString(),
  });
  await writeLocalDiscoveryEmails(next);
}

export async function removeDiscoveryEmail(email: string): Promise<DiscoveryEmailRecord[]> {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new Error("Missing email.");
  }

  const current = await readLocalDiscoveryEmails();
  const target = current.find((item) => item.email_normalized === normalized);
  if (!target) return current.filter((item) => item.status === "active");

  let next = upsertLocalDiscoveryEmail(current, normalized, {
    status: "removed",
    is_primary: false,
  });

  if (target.is_primary) {
    const nextPrimary = next.find((item) => item.email_normalized !== normalized && item.status === "active");
    if (nextPrimary) {
      next = upsertLocalDiscoveryEmail(next, nextPrimary.email_normalized, { is_primary: true });
    }
  }

  await writeLocalDiscoveryEmails(next);

  const userId = await getCurrentSessionUserId();
  if (userId) {
    const { error } = await supabase
      .from("user_discovery_emails")
      .update({
        status: "removed",
        is_primary: false,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId)
      .eq("email_normalized", normalized);

    if (error) {
      throw new Error(humanizeDiscoveryEmailError(error.message || "Could not remove discovery email."));
    }
  }

  return next.filter((item) => item.status === "active");
}
