/**
 * Gates “Did you receive your payout?” on My Claims using catalog payout window + deadline.
 * When `payout_estimate_*` are set, “today” must fall in that inclusive local calendar range.
 * When both are missing, we only show after the filing deadline (if any).
 */

export type PayoutPromptGateFields = {
  deadlineDate: string | null;
  payoutEstimateStartDate: string | null;
  payoutEstimateEndDate: string | null;
};

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseYmdLocalStart(ymd: string | null): Date | null {
  if (!ymd || typeof ymd !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(day)) return null;
  const dt = new Date(y, mo - 1, day);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== day) return null;
  return startOfLocalDay(dt);
}

export function isWithinManualPayoutPromptWindow(
  item: PayoutPromptGateFields,
  now: Date = new Date(),
): boolean {
  const today = startOfLocalDay(now);
  const estStart = parseYmdLocalStart(item.payoutEstimateStartDate);
  const estEnd = parseYmdLocalStart(item.payoutEstimateEndDate);
  const deadline = parseYmdLocalStart(item.deadlineDate);

  if (estStart && estEnd) {
    return today >= estStart && today <= estEnd;
  }
  if (estStart && !estEnd) {
    return today >= estStart;
  }
  if (!estStart && estEnd) {
    return today <= estEnd;
  }

  if (deadline) {
    return today >= deadline;
  }

  return false;
}
