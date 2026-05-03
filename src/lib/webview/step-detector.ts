import type { Adapter, Step } from "../adapters/types";
import { logWarn } from "../runtimeLogger";

/**
 * Detect which step matches the current URL.
 * Prefers the *most specific* match (longest matching pattern) so that
 * e.g. "/Claimant/UnknownClaimForm" wins over "veritaconnect.com/subscriptionmembershipsettlement".
 */
export function detectStep(url: string, adapter: Adapter): Step | null {
  const safeUrl = String(url || "");
  let best: { step: Step; specificity: number } | null = null;

  for (const step of adapter.steps) {
    let specificity = 0;

    if (step.match.url_contains && step.match.url_contains.length > 0) {
      for (const pattern of step.match.url_contains) {
        if (safeUrl.includes(pattern)) {
          const base = pattern.length;
          const pathOnlyBonus = pattern.startsWith("/") ? 200 : 0;
          specificity = Math.max(specificity, base + pathOnlyBonus);
          break;
        }
      }
    }

    if (step.match.url_regex) {
      try {
        const regex = new RegExp(step.match.url_regex);
        if (regex.test(safeUrl)) {
          specificity = Math.max(specificity, (step.match.url_regex.length || 0) + 100);
        }
      } catch (e) {
        logWarn(`Invalid regex in step ${step.id}`, step.match.url_regex, e);
      }
    }

    if (specificity > 0 && (!best || specificity > best.specificity)) {
      best = { step, specificity };
    }
  }

  return best ? best.step : null;
}

/**
 * Get a generic step for when no specific step matches.
 * This provides fallback instructions.
 */
export function getGenericStep(): Step {
  return {
    id: "generic",
    label: "Continue",
    match: {},
    instructions: [
      "Keep going on the official page.",
      "When you're done, tap 'I submitted' below.",
    ],
    prefill_actions: [],
  };
}
