import type { PrefillAction, PrefillTarget, Step } from "../adapters/types";
import type { ProfileData } from "../../storage/profile";
import { resolveProfileValue } from "./profile-mapper";
import { applyTransforms } from "../transforms";

/** Normalize action to array of targets (target or targets). */
function getTargets(action: PrefillAction): PrefillTarget[] {
  if (Array.isArray(action.targets) && action.targets.length > 0) {
    return action.targets;
  }
  if (action.target && (action.target.byName || action.target.byId || action.target.bySelector)) {
    return [action.target];
  }
  return [];
}

/** Build one selector string from one target. */
function targetToSelector(t: PrefillTarget): string {
  if (t.byName) {
    const name = escapeSelectorAttr(t.byName);
    return `input[name="${name}"], select[name="${name}"]`;
  }
  if (t.byId) {
    const id = escapeSelectorAttr(t.byId);
    return `#${id}`;
  }
  if (t.bySelector) return t.bySelector;
  return "";
}

/** Alternates to try for country dropdowns (value or label may be full name or code). */
function getCountryAlternates(value: string): string[] {
  const v = value.trim();
  const lower = v.toLowerCase();
  const canon: Record<string, string[]> = {
    canada: ["Canada", "CA", "CAN", "canada", "ca"],
    ca: ["CA", "Canada", "CAN", "ca", "canada"],
    us: ["US", "USA", "United States", "United States of America", "us", "usa"],
    usa: ["USA", "US", "United States", "usa", "us"],
    "united states": ["United States", "US", "USA", "united states", "us", "usa"],
  };
  if (canon[lower]) return canon[lower];
  return [v];
}

/** Alternates to try for state/province/region dropdowns (scroll selects often use code or full name). */
function getRegionAlternates(value: string): string[] {
  const v = value.trim();
  const upper = v.toUpperCase();
  const lower = v.toLowerCase();
  // Canadian provinces
  const ca: Record<string, string[]> = {
    ab: ["AB", "Alberta", "alberta"],
    alberta: ["Alberta", "AB", "ab"],
    bc: ["BC", "British Columbia", "British Columbia", "british columbia"],
    "british columbia": ["British Columbia", "BC", "bc"],
    mb: ["MB", "Manitoba", "manitoba"],
    manitoba: ["Manitoba", "MB", "mb"],
    nb: ["NB", "New Brunswick", "new brunswick"],
    "new brunswick": ["New Brunswick", "NB", "nb"],
    nl: ["NL", "Newfoundland and Labrador", "Newfoundland", "newfoundland"],
    ns: ["NS", "Nova Scotia", "nova scotia"],
    "nova scotia": ["Nova Scotia", "NS", "ns"],
    nt: ["NT", "Northwest Territories", "northwest territories"],
    nu: ["NU", "Nunavut", "nunavut"],
    on: ["ON", "Ontario", "ontario"],
    ontario: ["Ontario", "ON", "on"],
    pe: ["PE", "Prince Edward Island", "Prince Edward Island", "prince edward island"],
    qc: ["QC", "Quebec", "Québec", "quebec"],
    quebec: ["Quebec", "Québec", "QC", "qc"],
    sk: ["SK", "Saskatchewan", "saskatchewan"],
    saskatchewan: ["Saskatchewan", "SK", "sk"],
    yt: ["YT", "Yukon", "yukon"],
    yukon: ["Yukon", "YT", "yt"],
  };
  if (ca[lower] || ca[upper.toLowerCase()]) return ca[lower] || ca[upper.toLowerCase()]!;
  // US states - common ones
  const us: Record<string, string[]> = {
    al: ["AL", "Alabama", "alabama"],
    alabama: ["Alabama", "AL", "al"],
    ca: ["CA", "California", "california"],
    california: ["California", "CA", "ca"],
    fl: ["FL", "Florida", "florida"],
    florida: ["Florida", "FL", "fl"],
    ny: ["NY", "New York", "new york"],
    "new york": ["New York", "NY", "ny"],
    tx: ["TX", "Texas", "texas"],
    texas: ["Texas", "TX", "tx"],
    wa: ["WA", "Washington", "washington"],
    washington: ["Washington", "WA", "wa"],
  };
  if (us[lower] || us[upper.toLowerCase()]) return us[lower] || us[upper.toLowerCase()]!;
  return [v];
}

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
  const countryActions: PrefillAction[] = [];
  const otherActions: PrefillAction[] = [];

  for (const action of step.prefill_actions) {
    const targets = getTargets(action);
    const firstSelector = targets.length ? targetToSelector(targets[0]) : "";
    const selectorHint = firstSelector.toLowerCase();
    if (selectorHint.includes("country")) {
      countryActions.push(action);
    } else {
      otherActions.push(action);
    }
  }

  const orderedActions = [...countryActions, ...otherActions];

  for (const action of orderedActions) {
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

    const targets = getTargets(action);
    const selectors: string[] = [];
    for (const t of targets) {
      const sel = targetToSelector(t);
      if (sel && !selectors.includes(sel)) selectors.push(sel);
    }
    if (selectors.length === 0) continue;

    const selectorHint = selectors.join(" ").toLowerCase();
    const isCountryField = selectorHint.includes("country");
    const isRegionField =
      selectorHint.includes("province") ||
      selectorHint.includes("state") ||
      selectorHint.includes("region") ||
      selectorHint.includes("st");

    // For scroll-style <select>s: try multiple value/label alternates so we match whatever the form uses
    let valuesToTry: string[] = [value];
    if (isCountryField) valuesToTry = getCountryAlternates(value);
    else if (isRegionField) valuesToTry = getRegionAlternates(value);

    const safeSelectorsJson = JSON.stringify(selectors.map((s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")));
    const safeValue = JSON.stringify(value);
    const safeValuesToTryJson = JSON.stringify(valuesToTry);
    const delay = isCountryField ? 300 : 0;

    chunks.push(`
(function(){
  setTimeout(function() {
    var selectors = ${safeSelectorsJson};
    var el = null;
    for (var i = 0; i < selectors.length; i++) {
      el = document.querySelector(selectors[i]);
      if (el) break;
    }
    if (!el) return;
    
    if (el.tagName === 'SELECT') {
      var valuesToTry = ${safeValuesToTryJson};
      var found = false;
      for (var a = 0; a < valuesToTry.length && !found; a++) {
        var setValue = valuesToTry[a];
        if (el.value === setValue || (el.querySelector && el.querySelector('option[value="' + String(setValue).replace(/"/g, '\\\\"') + '"]'))) {
          el.value = setValue;
          found = true;
          break;
        }
        var options = el.options;
        var searchLower = setValue.toLowerCase();
        for (var j = 0; j < options.length; j++) {
          var optionText = (options[j].textContent || options[j].text || options[j].innerText || "").trim().toLowerCase();
          var optionValue = (options[j].value || "").toLowerCase();
          if (optionText === searchLower || optionText.indexOf(searchLower) !== -1 || optionValue === searchLower || optionValue.indexOf(searchLower) !== -1) {
            el.selectedIndex = j;
            el.value = options[j].value != null && options[j].value !== '' ? options[j].value : setValue;
            found = true;
            break;
          }
        }
      }
      if (found) {
        el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
        el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        try {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
          if (setter) { setter.call(el, el.value); }
        } catch (e) {}
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else {
      el.value = ${safeValue};
      el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    }
    el.focus();
    setTimeout(function() { el.blur(); }, 50);
  }, ${delay});
})();
`);
  }

  return chunks.join("");
}

function escapeSelectorAttr(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Generates a script that attaches listeners to form fields mapped to secrets
 * (adapter-defined + heuristic). When the user fills those fields, the value
 * is posted to React Native and saved to the vault.
 */
export function generateCaptureScript(step: Step): string {
  const chunks: string[] = [];
  const seenTypes = new Set<string>();

  // 1) Adapter-defined secret fields (with multiple targets)
  if (step.prefill_actions?.length) {
    for (const action of step.prefill_actions) {
      if (action.value.source !== "secret") continue;

      const secretType = action.value.key || action.value.type || "";
      if (!secretType || seenTypes.has(secretType)) continue;

      const targets = getTargets(action);
      const selectors: string[] = [];
      for (const t of targets) {
        const sel = targetToSelector(t);
        if (sel && !selectors.includes(sel)) selectors.push(sel);
      }
      if (selectors.length === 0) continue;

      seenTypes.add(secretType);
      const safeSelectorsJson = JSON.stringify(selectors.map((s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'")));
      const safeSecretType = JSON.stringify(secretType);

      chunks.push(`
(function(){
  var selectors = ${safeSelectorsJson};
  var el = null;
  for (var i = 0; i < selectors.length; i++) {
    el = document.querySelector(selectors[i]);
    if (el) break;
  }
  if (!el) return;
  function send() {
    var v = (el.value || '').trim();
    if (!v) return;
    try {
      var payload = { type: 'CLAIMLY_CAPTURE_SECRET', secretType: ${safeSecretType}, value: v };
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }
  el.addEventListener('change', send);
  el.addEventListener('blur', send);
})();
`);
    }
  }

  // 2) Heuristic: find inputs that look like secret fields by name/id/placeholder/aria-label
  chunks.push(getHeuristicCaptureScript());

  return chunks.join("");
}

/** Patterns: regex source (backslashes doubled so they survive JSON + RegExp). Order matters: more specific first (e.g. pin before claim_id so netpass → pin). */
const HEURISTIC_SECRET_PATTERNS: { pattern: string; vaultType: string }[] = [
  { pattern: "vin|vehicle\\\\s*id|vehicleid", vaultType: "vin" },
  { pattern: "vin\\\\s*last|last\\\\s*7", vaultType: "vin_last7" },
  { pattern: "pin|passcode|password|netpass|skauth", vaultType: "pin" },
  { pattern: "claim\\\\s*id|claim\\\\s*number|unique\\\\s*id|member\\\\s*id|notice\\\\s*id|class\\\\s*member|cpt\\\\s*id|netuser", vaultType: "claim_id" },
  { pattern: "ssn|social\\\\s*security|last\\\\s*4", vaultType: "ssn_last4" },
  { pattern: "account\\\\s*number|acct\\\\s*num", vaultType: "account_number" },
];

function getHeuristicCaptureScript(): string {
  const patternsJson = JSON.stringify(
    HEURISTIC_SECRET_PATTERNS.map((p) => ({ pattern: p.pattern, vaultType: p.vaultType })),
  );
  return `
(function(){
  var patterns = ${patternsJson};
  var inputs = document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select');
  function getLabel(el) {
    var name = (el.name || '').toLowerCase();
    var id = (el.id || '').toLowerCase();
    var placeholder = (el.placeholder || '').toLowerCase();
    var ariaLabel = (el.getAttribute && el.getAttribute('aria-label')) || '';
    if (typeof ariaLabel === 'string') ariaLabel = ariaLabel.toLowerCase();
    var label = (el.closest && el.closest('label') && el.closest('label').textContent) || '';
    if (typeof label === 'string') label = label.toLowerCase();
    return name + ' ' + id + ' ' + placeholder + ' ' + ariaLabel + ' ' + label;
  }
  function matchType(text) {
    for (var i = 0; i < patterns.length; i++) {
      try {
        var re = new RegExp(patterns[i].pattern, 'i');
        if (re.test(text)) return patterns[i].vaultType;
      } catch (e) {}
    }
    return null;
  }
  for (var i = 0; i < inputs.length; i++) {
    var el = inputs[i];
    var text = getLabel(el);
    var vaultType = matchType(text);
    if (!vaultType) continue;
    (function(element, type) {
      function send() {
        var v = (element.value || '').trim();
        if (!v) return;
        try {
          var payload = { type: 'CLAIMLY_CAPTURE_SECRET', secretType: type, value: v };
          if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
            window.ReactNativeWebView.postMessage(JSON.stringify(payload));
          }
        } catch (e) {}
      }
      element.addEventListener('change', send);
      element.addEventListener('blur', send);
    })(el, vaultType);
  }
})();
`;
}
