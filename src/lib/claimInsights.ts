import type { GmailUpdateEvent } from "../hooks/useGmailUpdates";

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(value: Date): string {
  return value.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function estimatePayoutWindowText(
  claim: { deadline_date: string | null } | null,
  submittedAt: string | null,
  events: GmailUpdateEvent[],
): string {
  const approved = events.find((event) => event.event_type === "claim_approved");
  const approvedDate = parseDate(approved?.message_date ?? approved?.created_at ?? null);
  if (approvedDate) {
    const start = addDays(approvedDate, 14);
    const end = addDays(approvedDate, 75);
    return `Approval email found. Many admins pay around ${formatDate(start)} to ${formatDate(end)}.`;
  }

  const deadline = parseDate(claim?.deadline_date ?? null);
  if (deadline) {
    const start = addDays(deadline, 60);
    const end = addDays(deadline, 240);
    return `Claim deadline is ${formatDate(deadline)}. Payouts often start around ${formatDate(start)} to ${formatDate(end)}.`;
  }

  const submitted = parseDate(submittedAt);
  if (submitted) {
    const start = addDays(submitted, 30);
    const end = addDays(submitted, 180);
    return `Based on your submitted date (${formatDate(submitted)}), many settlements pay between ${formatDate(start)} and ${formatDate(end)}.`;
  }

  return "No firm payout date in claim data yet. We will tighten this estimate as Gmail updates arrive.";
}

export function conciseEventSentence(event: GmailUpdateEvent): string {
  switch (event.event_type) {
    case "claim_received":
      return "Settlement admin acknowledged your claim submission.";
    case "claim_approved":
      return "Settlement admin indicates your claim is approved or eligible for payment.";
    case "claim_denied":
      return "Settlement admin reported a denial or a problem to fix on your claim.";
    case "deadline_reminder":
      return "Settlement admin sent a deadline reminder for this case.";
    case "settlement_update":
      return "Settlement admin sent a general case update.";
    case "payout_detected":
      return "Payment email detected from settlement administration.";
    default: {
      const subject = (event.subject ?? "").trim();
      if (!subject) return "Settlement admin sent an update email.";
      const clipped = subject.length > 100 ? subject.slice(0, 100).trimEnd() + "..." : subject;
      return `Update email: ${clipped}`;
    }
  }
}

export function summarizeClaimEvents(events: GmailUpdateEvent[], max = 3): string[] {
  if (!events.length) {
    return ["No linked settlement-admin emails yet. We are still tracking."];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const event of events) {
    const key = `${event.event_type}:${event.subject ?? ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(conciseEventSentence(event));
    if (out.length >= max) break;
  }
  return out;
}
