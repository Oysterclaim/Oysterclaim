import type { QueueStatus } from "../types";

export function isSubmittedClaimStatus(status: QueueStatus | undefined): boolean {
  return status === "submitted_user" || status === "paid" || status === "fee_paid";
}

export function countSubmittedClaims(
  ids: string[],
  statusById: Record<string, QueueStatus | undefined>,
): number {
  let total = 0;
  for (const id of ids) {
    if (isSubmittedClaimStatus(statusById[id])) total += 1;
  }
  return total;
}

