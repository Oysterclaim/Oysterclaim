import type { PrefillAction, Step } from "../adapters/types";
import type { ProfileData } from "../../storage/profile";
import { resolveProfileValue } from "./profile-mapper";
import { applyTransforms } from "../transforms";

/**
 * Secrets map: key is secret_type (e.g. "claim_id", "vin_last7").
 * Values are plaintext from vault (caller resolves async).
 */
export function generatePrefillScript(
  step: Step,
  profile: ProfileData,
  secrets: Record<string, string>,
): string {
  if (!step.prefill_actions || step.prefill_actions.length === 0) {
    return "";
  }

  const chunks: string[] = [];

  for (const action of step.prefill_actions) {
    let value = "";

    if (action.value.source === "profile") {
      value = resolveProfileValue(action.value.key || "", profile);
    } else if (action.value.source === "secret") {
      const secretKey = action.value.key || action.value.type || "";
      value = secrets[secretKey] || "";
    } else if (action.value.source === "constant") {
      value = action.value.value || "";
    }

    if (action.value.transform && action.value.transform.length > 0) {
      value = applyTransforms(value, action.value.transform);
    }

    if (!value) continue;

    let selector = "";
    if (action.target.byName) {
      const name = escapeSelectorAttr(action.target.byName);
      selector = `input[name="${name}"], select[name="${name}"]`;
    } else if (action.target.byId) {
      const id = escapeSelectorAttr(action.target.byId);
      selector = `#${id}`;
    } else if (action.target.bySelector) {
      selector = action.target.bySelector;
    }

    if (!selector) continue;

    const safeSelector = selector.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const safeValue = JSON.stringify(value);

    chunks.push(`
(function(){
  var el = document.querySelector('${safeSelector}');
  if (!el) return;
  el.value = ${safeValue};
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
})();
`);
  }

  return chunks.join("");
}

function escapeSelectorAttr(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
