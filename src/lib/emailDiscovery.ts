import { triggerHIBPBreachScan, type HIBPScanTrigger, type HibpPreviewBreach } from "./hibpDiscovery";
import { clearHibpRetry, isHibpRateLimitedError, scheduleHibpRetry } from "./hibpRetryQueue";
import type { UserClaimCandidate, UserWatchItem } from "../types";

export type EmailDiscoveryProvider = "hibp" | "databreach";

export type EmailDiscoveryProviderStatus =
  | { provider: EmailDiscoveryProvider; ok: true; mappedCandidates: UserClaimCandidate[]; watchItems: UserWatchItem[] }
  | { provider: EmailDiscoveryProvider; ok: false; skipped?: true; reason?: string; error?: string };

export type EmailDiscoveryScanResult = {
  ok: boolean;
  mappedCandidates: UserClaimCandidate[];
  watchItems: UserWatchItem[];
  previewBreaches: HibpPreviewBreach[];
  providerStatuses: EmailDiscoveryProviderStatus[];
};

type TriggerEmailDiscoveryArgs = {
  email: string;
  trigger: HIBPScanTrigger;
};

export function isFailedEmailDiscoveryProviderStatus(
  status: EmailDiscoveryProviderStatus,
): status is Extract<EmailDiscoveryProviderStatus, { ok: false }> {
  return status.ok === false;
}

function mergeCandidates(candidates: UserClaimCandidate[]): UserClaimCandidate[] {
  const byClaimId = new Map<string, UserClaimCandidate>();
  for (const candidate of candidates) {
    const existing = byClaimId.get(candidate.claim_id);
    if (!existing) {
      byClaimId.set(candidate.claim_id, candidate);
      continue;
    }

    const existingEmails = new Set(existing.source_emails ?? []);
    for (const email of candidate.source_emails ?? []) existingEmails.add(email);

    byClaimId.set(candidate.claim_id, {
      ...existing,
      source_emails: Array.from(existingEmails),
      updated_at: candidate.updated_at ?? existing.updated_at,
    });
  }
  return Array.from(byClaimId.values());
}

function mergeWatchItems(items: UserWatchItem[]): UserWatchItem[] {
  const byWatchKey = new Map<string, UserWatchItem>();
  for (const item of items) {
    if (!byWatchKey.has(item.watch_key)) {
      byWatchKey.set(item.watch_key, item);
    }
  }
  return Array.from(byWatchKey.values());
}

async function triggerDataBreachEvidenceScan(): Promise<EmailDiscoveryProviderStatus> {
  // Prepared intentionally as a parallel breach-evidence lane. We only enable the
  // real adapter once we have a compliant, stable integration path.
  return {
    provider: "databreach",
    ok: false,
    skipped: true,
    reason: "provider_not_enabled",
  };
}

export async function triggerEmailDiscoveryScan(args: TriggerEmailDiscoveryArgs): Promise<EmailDiscoveryScanResult> {
  const providerStatuses: EmailDiscoveryProviderStatus[] = [];

  const hibpResult = await triggerHIBPBreachScan(args);
  let previewBreaches: HibpPreviewBreach[] = [];
  if (hibpResult.ok) {
    previewBreaches = hibpResult.previewBreaches ?? [];
    await clearHibpRetry(args.email);
    providerStatuses.push({
      provider: "hibp",
      ok: true,
      mappedCandidates: hibpResult.mappedCandidates,
      watchItems: hibpResult.watchItems ?? [],
    });
  } else {
    const rateLimitedError = "error" in hibpResult ? hibpResult.error : undefined;
    const hibpRateLimited = isHibpRateLimitedError(rateLimitedError);
    if (hibpRateLimited) {
      await scheduleHibpRetry(args.email, rateLimitedError);
    } else {
      await clearHibpRetry(args.email);
    }
    providerStatuses.push({
      provider: "hibp",
      ok: false,
      skipped: hibpResult.skipped ? true : undefined,
      reason: hibpRateLimited ? "rate_limited" : "reason" in hibpResult ? hibpResult.reason : undefined,
      error: "error" in hibpResult ? hibpResult.error : undefined,
    });
  }

  providerStatuses.push(await triggerDataBreachEvidenceScan());

  const mappedCandidates = mergeCandidates(
    providerStatuses.flatMap((status) => (status.ok ? status.mappedCandidates : [])),
  );
  const watchItems = mergeWatchItems(
    providerStatuses.flatMap((status) => (status.ok ? status.watchItems : [])),
  );

  return {
    ok: providerStatuses.some((status) => status.ok),
    mappedCandidates,
    watchItems,
    previewBreaches,
    providerStatuses,
  };
}
