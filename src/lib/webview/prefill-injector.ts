import type { PrefillAction, PrefillTarget, Step } from "../adapters/types";
import type { ProfileData } from "../../storage/profile";
import { normalizeProfileKey, resolveProfileValue } from "./profile-mapper";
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
function targetToSelector(target: PrefillTarget): string {
  if (target.byName) {
    const name = escapeSelectorAttr(target.byName);
    return [
      `input[name="${name}"]`,
      `textarea[name="${name}"]`,
      `select[name="${name}"]`,
      `[name="${name}"][role="combobox"]`,
      `[name="${name}"][contenteditable="true"]`,
    ].join(", ");
  }
  if (target.byId) {
    const id = escapeSelectorAttr(target.byId);
    return [
      `#${id}`,
      `[id="${id}"]`,
    ].join(", ");
  }
  if (target.bySelector) return target.bySelector;
  return "";
}

function escapeSelectorAttr(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function uniqueValues(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (!out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

function normalizeLookupKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function getLocationHints(value: string): string[] {
  const raw = value.trim();
  if (!raw) return [];

  const parts = raw
    .split(/[,;/|]+|\(|\)|\s+-\s+/g)
    .map((part) => part.trim())
    .filter(Boolean);

  const withoutPrefixes = parts
    .map((part) =>
      part
        .replace(/^state of\s+/i, "")
        .replace(/^province of\s+/i, "")
        .replace(/^country of\s+/i, "")
        .trim(),
    )
    .filter(Boolean);

  return uniqueValues([raw, ...parts, ...withoutPrefixes]);
}

const COUNTRY_ALT_MAP: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};

  const register = (aliases: string[], alternatives: string[]) => {
    const normalizedAlternatives = uniqueValues(alternatives);
    for (const alias of aliases) {
      const key = normalizeLookupKey(alias);
      if (!key) continue;
      map[key] = normalizedAlternatives;
    }
  };

  register(
    [
      "US",
      "USA",
      "U.S.",
      "U.S.A.",
      "United States",
      "United States of America",
      "America",
    ],
    [
      "US",
      "USA",
      "United States",
      "United States of America",
      "U.S.",
      "U.S.A.",
      "us",
      "usa",
      "united states",
      "united states of america",
    ],
  );

  register(
    [
      "CA",
      "CAN",
      "Canada",
      "C.A.",
    ],
    [
      "CA",
      "CAN",
      "Canada",
      "ca",
      "can",
      "canada",
    ],
  );

  return map;
})();

/** Alternates to try for country dropdowns (value/label may be full name or code). */
function getCountryAlternates(value: string): string[] {
  const v = value.trim();
  const hints = getLocationHints(v);
  const out: string[] = [v];

  for (const hint of hints) {
    out.push(hint);
    const lookup = COUNTRY_ALT_MAP[normalizeLookupKey(hint)];
    if (lookup && lookup.length) out.push(...lookup);
  }

  return uniqueValues(out);
}

const REGION_PAIRS: Array<[string, string]> = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"],
];

const REGION_ALT_MAP: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};

  const register = (aliases: string[], alternatives: string[]) => {
    const normalizedAlternatives = uniqueValues(alternatives);
    for (const alias of aliases) {
      const key = normalizeLookupKey(alias);
      if (!key) continue;
      map[key] = normalizedAlternatives;
    }
  };

  for (const [code, name] of REGION_PAIRS) {
    const codeLower = code.toLowerCase();
    const nameLower = name.toLowerCase();
    const base = uniqueValues([code, codeLower, name, nameLower]);
    register(
      [
        code,
        codeLower,
        name,
        nameLower,
        nameLower.replace(/\s+/g, ""),
        `State of ${name}`,
        `Province of ${name}`,
      ],
      base,
    );
  }

  return map;
})();

/** Alternates to try for state/province/region dropdowns. */
function getRegionAlternates(value: string): string[] {
  const v = value.trim();
  const hints = getLocationHints(v);
  const out: string[] = [v];

  for (const hint of hints) {
    out.push(hint);
    const lookup = REGION_ALT_MAP[normalizeLookupKey(hint)];
    if (lookup && lookup.length) out.push(...lookup);
  }

  return uniqueValues(out);
}

function getPhoneAlternates(value: string): string[] {
  const raw = value.trim();
  const digits = raw.replace(/\D+/g, "");
  const alternates: string[] = [raw];

  if (digits) {
    alternates.push(digits);
    if (digits.length === 11 && digits.startsWith("1")) {
      alternates.push(digits.slice(1));
    }
    const ten = digits.length >= 10 ? digits.slice(-10) : "";
    if (ten.length === 10) {
      alternates.push(`(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`);
      alternates.push(`${ten.slice(0, 3)}-${ten.slice(3, 6)}-${ten.slice(6)}`);
      alternates.push(`${ten.slice(0, 3)} ${ten.slice(3, 6)} ${ten.slice(6)}`);
    }
  }

  return uniqueValues(alternates);
}

function getPostalAlternates(value: string): string[] {
  const raw = value.trim();
  const upper = raw.toUpperCase();
  const compact = upper.replace(/[\s-]+/g, "");
  const alternates: string[] = [raw, upper, compact];

  if (/^\d{9}$/.test(compact)) {
    alternates.push(`${compact.slice(0, 5)}-${compact.slice(5)}`);
  }
  if (/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact)) {
    alternates.push(`${compact.slice(0, 3)} ${compact.slice(3)}`);
  }

  return uniqueValues(alternates);
}

type ResolvedPrefillAction = {
  id: string;
  selectors: string[];
  value: string;
  valuesToTry: string[];
  fieldKind: "country" | "region" | "phone" | "email" | "postal" | "generic";
};

type PrefillScriptOptions = {
  singlePass?: boolean;
};

function inferFieldKind(
  selectors: string[],
  baseValue: string,
  sourceKey?: string,
): ResolvedPrefillAction["fieldKind"] {
  const normalizedSourceKey = String(sourceKey || "").toLowerCase().trim();
  if (normalizedSourceKey === "address.country") return "country";
  if (normalizedSourceKey === "address.region" || normalizedSourceKey === "address.state") return "region";
  if (
    normalizedSourceKey === "address.postal_code" ||
    normalizedSourceKey === "address.postalcode" ||
    normalizedSourceKey === "address.zip"
  ) {
    return "postal";
  }
  if (normalizedSourceKey === "contact.email") return "email";
  if (normalizedSourceKey === "contact.phone" || normalizedSourceKey === "contact.phone_number") return "phone";

  const trimmedValue = baseValue.trim();
  if (trimmedValue.includes("@")) return "email";

  const digits = trimmedValue.replace(/\D+/g, "");
  if (digits.length >= 10) return "phone";

  const hint = selectors.join(" ").toLowerCase();

  if (hint.includes("country")) return "country";
  if (
    /\[(?:name|id)=["']st["']\]/.test(hint) ||
    /\b(?:name|id)\s*=\s*["']st["']/.test(hint) ||
    hint.includes("statecode") ||
    hint.includes("stateprovince")
  ) {
    return "region";
  }
  if (hint.includes("province") || hint.includes("state") || hint.includes("region") || hint.includes("county")) {
    return "region";
  }
  if (hint.includes("postal") || hint.includes("zip") || hint.includes("postcode")) return "postal";
  if (hint.includes("phone") || hint.includes("mobile") || hint.includes("cell") || hint.includes("tel")) return "phone";
  if (hint.includes("email") || hint.includes("e-mail") || hint.includes("mail")) return "email";

  return "generic";
}

function buildValueAlternates(baseValue: string, fieldKind: ResolvedPrefillAction["fieldKind"]): string[] {
  if (fieldKind === "country") return getCountryAlternates(baseValue);
  if (fieldKind === "region") return getRegionAlternates(baseValue);
  if (fieldKind === "phone") return getPhoneAlternates(baseValue);
  if (fieldKind === "postal") return getPostalAlternates(baseValue);
  return uniqueValues([baseValue]);
}

function shouldSkipSecretAutofill(secretKeyRaw: string): boolean {
  const key = String(secretKeyRaw || "").trim().toLowerCase();
  if (!key) return false;
  const normalized = key.replace(/[^a-z0-9]+/g, "_");
  // Allow scoped claim IDs/PINs to autofill in their own claim flow.
  // Skip only unknown "other" values.
  return normalized === "other";
}

function normalizeSelectorKey(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function containsDeniedAutofillToken(value: string): boolean {
  const normalized = normalizeSelectorKey(value);
  if (!normalized) return false;
  return (
    normalized.includes("signature") ||
    normalized.includes("attest") ||
    normalized.includes("certif") ||
    normalized.includes("consent") ||
    normalized.includes("agreement") ||
    normalized.includes("terms") ||
    normalized.includes("acknowledg") ||
    normalized.includes("declaration") ||
    normalized.includes("checkbox") ||
    normalized.includes("type='checkbox'") ||
    normalized.includes('type="checkbox"') ||
    normalized.includes("type='radio'") ||
    normalized.includes('type="radio"') ||
    normalized.includes("payment") ||
    normalized.includes("creditcard") ||
    normalized.includes("debitcard") ||
    normalized.includes("cardnumber") ||
    normalized.includes("card-number") ||
    normalized.includes("cvv") ||
    normalized.includes("cvc") ||
    normalized.includes("security code") ||
    normalized.includes("routing") ||
    normalized.includes("bankaccount")
  );
}

function shouldSkipDeniedAutofillAction(action: PrefillAction, selectors: string[]): boolean {
  const sourceKey = String(action.value.key || action.value.type || "").trim();
  if (containsDeniedAutofillToken(sourceKey)) return true;

  for (const selector of selectors) {
    if (containsDeniedAutofillToken(selector)) return true;
  }

  const targets = getTargets(action);
  for (const target of targets) {
    if (target.byName && containsDeniedAutofillToken(target.byName)) return true;
    if (target.byId && containsDeniedAutofillToken(target.byId)) return true;
    if (target.bySelector && containsDeniedAutofillToken(target.bySelector)) return true;
  }

  return false;
}

/**
 * Secrets map: key is secret_type (e.g. "claim_id", "vin_last7").
 * Values are plaintext from vault (caller resolves async).
 */
export function generatePrefillScript(
  step: Step,
  profile: ProfileData,
  secrets: Record<string, string>,
  debug = false,
  options: PrefillScriptOptions = {},
): string {
  if (!step.prefill_actions || step.prefill_actions.length === 0) {
    return "";
  }

  const resolvedActions: ResolvedPrefillAction[] = [];

  for (const action of step.prefill_actions) {
    let value = "";

    if (action.value.source === "profile") {
      value = resolveProfileValue(action.value.key || "", profile);
    } else if (action.value.source === "secret") {
      const secretKey = action.value.key || action.value.type || "";
      if (shouldSkipSecretAutofill(secretKey)) continue;
      value = secrets[secretKey] || "";
    } else if (action.value.source === "constant") {
      value = action.value.value || "";
    }

    if (action.value.transform && action.value.transform.length > 0) {
      value = applyTransforms(value, action.value.transform);
    }

    const trimmedValue = value.trim();
    if (!trimmedValue) continue;

    const targets = getTargets(action);
    const selectors = uniqueValues(
      targets
        .map((target) => targetToSelector(target))
        .filter((selector) => selector.length > 0),
    );
    if (selectors.length === 0) continue;
    if (shouldSkipDeniedAutofillAction(action, selectors)) continue;

    const fieldKind = inferFieldKind(selectors, trimmedValue, action.value.key);
    const valuesToTry = buildValueAlternates(trimmedValue, fieldKind);
    const sourceKey = String(action.value.key || action.value.type || action.value.source || "").trim();
    const actionId = `${sourceKey || "unknown"}:${resolvedActions.length}:${fieldKind}`;

    resolvedActions.push({
      id: actionId,
      selectors,
      value: trimmedValue,
      valuesToTry,
      fieldKind,
    });
  }

  if (!resolvedActions.length) return "";

  const actionPriority: Record<ResolvedPrefillAction["fieldKind"], number> = {
    country: 0,
    region: 1,
    phone: 2,
    email: 2,
    generic: 2,
    postal: 3,
  };
  resolvedActions.sort((a, b) => actionPriority[a.fieldKind] - actionPriority[b.fieldKind]);

  const safeActionsJson = JSON.stringify(resolvedActions).replace(/<\/(script)/gi, "<\\/$1");
  const safeDebugJson = JSON.stringify(!!debug);
  const safeSinglePassJson = JSON.stringify(!!options.singlePass);

  return `
(function() {
  try {
    var actions = ${safeActionsJson};
    var debugEnabled = ${safeDebugJson};
    var singlePassMode = ${safeSinglePassJson};
    if (!Array.isArray(actions) || actions.length === 0) return;

    var GLOBAL_KEY = '__claimlyPrefillV2';
    var rootWindow = window;

    if (rootWindow[GLOBAL_KEY] && typeof rootWindow[GLOBAL_KEY].cleanup === 'function') {
      try { rootWindow[GLOBAL_KEY].cleanup(); } catch (e) {}
    }

    var state = {
      timers: [],
      observer: null,
      focusHandler: null,
      trustedInputHandler: null,
      trustedChangeHandler: null,
      trustedKeydownHandler: null,
      readystatechangeHandler: null,
      loadHandler: null,
      geoRetryCount: 0,
      geoReadyAt: 0,
      failedActionIds: Object.create(null)
    };

    function trackTimer(id) {
      state.timers.push(id);
      return id;
    }

    function cleanup() {
      for (var i = 0; i < state.timers.length; i++) {
        try { clearTimeout(state.timers[i]); } catch (e) {}
      }
      state.timers = [];

      if (state.observer) {
        try { state.observer.disconnect(); } catch (e) {}
        state.observer = null;
      }

      if (state.focusHandler) {
        try { document.removeEventListener('focusin', state.focusHandler, true); } catch (e) {}
        state.focusHandler = null;
      }

      if (state.trustedInputHandler) {
        try { document.removeEventListener('input', state.trustedInputHandler, true); } catch (e) {}
        state.trustedInputHandler = null;
      }

      if (state.trustedChangeHandler) {
        try { document.removeEventListener('change', state.trustedChangeHandler, true); } catch (e) {}
        state.trustedChangeHandler = null;
      }

      if (state.trustedKeydownHandler) {
        try { document.removeEventListener('keydown', state.trustedKeydownHandler, true); } catch (e) {}
        state.trustedKeydownHandler = null;
      }

      if (state.readystatechangeHandler) {
        try { document.removeEventListener('readystatechange', state.readystatechangeHandler); } catch (e) {}
        state.readystatechangeHandler = null;
      }

      if (state.loadHandler) {
        try { window.removeEventListener('load', state.loadHandler); } catch (e) {}
        state.loadHandler = null;
      }
    }

    rootWindow[GLOBAL_KEY] = {
      version: 2,
      cleanup: cleanup
    };

    function normalize(value) {
      return String(value == null ? '' : value)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
    }

    function normalizeCompact(value) {
      return normalize(value).replace(/[^a-z0-9]+/g, '');
    }

    function shortText(value) {
      var text = String(value == null ? '' : value).trim();
      if (text.length <= 80) return text;
      return text.slice(0, 80) + '...';
    }

    function describeElement(el) {
      if (!el) return null;
      var tag = String(el.tagName || '').toLowerCase();
      var out = {
        tag: tag,
        id: shortText(el.id || ''),
        name: shortText(el.name || ''),
        role: shortText((el.getAttribute && el.getAttribute('role')) || ''),
        type: shortText(el.type || ''),
        visible: isVisible(el),
      };
      if (tag === 'select' && el.options) {
        out.selectedIndex = typeof el.selectedIndex === 'number' ? el.selectedIndex : -1;
        out.optionsCount = el.options.length || 0;
      }
      return out;
    }

    function postDebug(eventName, payload) {
      if (!debugEnabled) return;
      try {
        if (!window.ReactNativeWebView || typeof window.ReactNativeWebView.postMessage !== 'function') return;
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'CLAIMLY_PREFILL_DEBUG',
          event: eventName,
          payload: payload || {}
        }));
      } catch (e) {}
    }

    function isVisible(el) {
      if (!el || !(el instanceof Element)) return false;
      var rects = el.getClientRects ? el.getClientRects() : null;
      if (!rects || rects.length === 0) return false;
      var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (!style) return true;
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      return true;
    }

    function dispatch(el, name) {
      try {
        el.dispatchEvent(new Event(name, { bubbles: true, cancelable: true }));
      } catch (e) {
        try {
          var event = document.createEvent('Event');
          event.initEvent(name, true, true);
          el.dispatchEvent(event);
        } catch (err) {}
      }
    }

    function markUserEdited(el) {
      if (!el || typeof el.setAttribute !== 'function') return;
      try {
        el.setAttribute('data-claimly-user-edited', '1');
      } catch (e) {}
    }

    function wasUserEdited(el) {
      if (!el || typeof el.getAttribute !== 'function') return false;
      try {
        return el.getAttribute('data-claimly-user-edited') === '1';
      } catch (e) {
        return false;
      }
    }

    function looksValidationStuck(el) {
      if (!el) return false;

      var current = String(getCurrentValue(el) || '').trim();
      if (!current) return false;

      var ariaInvalid = false;
      var classInvalid = false;
      try {
        ariaInvalid = typeof el.getAttribute === 'function' && String(el.getAttribute('aria-invalid') || '').toLowerCase() === 'true';
      } catch (e) {}
      try {
        var className = normalize(String(el.className || ''));
        classInvalid = className.indexOf('invalid') >= 0 || className.indexOf('error') >= 0 || className.indexOf('required') >= 0;
      } catch (e) {}

      return ariaInvalid || classInvalid;
    }

    function replayValidationEvents(el) {
      if (!looksValidationStuck(el)) return;

      try {
        if (typeof el.setCustomValidity === 'function') {
          el.setCustomValidity('');
        }
      } catch (e) {}

      dispatch(el, 'focus');
      dispatch(el, 'input');
      dispatch(el, 'change');
      dispatch(el, 'keyup');
      dispatch(el, 'blur');
      dispatch(el, 'focusout');
    }

    function dispatchCommonEvents(el) {
      try {
        if (typeof el.focus === 'function') {
          el.focus();
        }
      } catch (e) {}
      dispatch(el, 'focus');
      dispatch(el, 'input');
      dispatch(el, 'change');
      dispatch(el, 'keyup');
      trackTimer(setTimeout(function() {
        dispatch(el, 'blur');
        dispatch(el, 'focusout');
        replayValidationEvents(el);
      }, 0));
      trackTimer(setTimeout(function() {
        replayValidationEvents(el);
      }, 140));
    }

    function setNativeValue(el, value) {
      var prototype = el;
      while (prototype) {
        var descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
        if (descriptor && typeof descriptor.set === 'function') {
          descriptor.set.call(el, value);
          return true;
        }
        prototype = Object.getPrototypeOf(prototype);
      }

      try {
        el.value = value;
        return true;
      } catch (e) {
        return false;
      }
    }

    function syncReactValueTracker(el, previousValue) {
      if (!el) return;
      try {
        var tracker = el._valueTracker;
        if (tracker && typeof tracker.setValue === 'function') {
          tracker.setValue(String(previousValue == null ? '' : previousValue));
        }
      } catch (e) {}
    }

    function isInputLike(el) {
      if (!el || !el.tagName) return false;
      var tag = el.tagName.toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        var type = String(el.type || '').toLowerCase();
        if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'checkbox' || type === 'radio' || type === 'file') {
          return false;
        }
        return true;
      }
      return false;
    }

    function isCustomSelectable(el) {
      if (!el || !el.getAttribute) return false;
      var role = (el.getAttribute('role') || '').toLowerCase();
      var hasPopup = (el.getAttribute('aria-haspopup') || '').toLowerCase();
      return role === 'combobox' || role === 'listbox' || hasPopup === 'listbox';
    }

    function unwrapFillable(el) {
      if (!el) return null;
      if (isInputLike(el) || String(el.tagName || '').toLowerCase() === 'select' || el.isContentEditable || isCustomSelectable(el)) {
        return el;
      }

      if (el.querySelector) {
        var nested = el.querySelector(
          'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select, [contenteditable="true"], [role="combobox"], [aria-haspopup="listbox"]'
        );
        if (nested) return nested;
      }
      return el;
    }

    function queryFirst(selectors, action) {
      var best = null;
      var bestScore = -9999;
      var bestVisible = null;
      var bestVisibleScore = -9999;
      var considered = 0;
      var kind = action && action.fieldKind ? action.fieldKind : 'generic';

      function scoreCandidate(el) {
        if (!el) return -9999;
        var score = 0;
        var visible = isVisible(el);
        var tag = String(el.tagName || '').toLowerCase();
        if (tag === 'select') score += 8;
        if (isCustomSelectable(el)) score += 7;
        if (isInputLike(el)) score += 5;
        if (visible) score += 4;
        if ((kind === 'country' || kind === 'region' || kind === 'postal') && !visible) score -= 14;
        if (el.disabled) score -= 10;
        if (el.readOnly) score -= 5;
        return score;
      }

      for (var i = 0; i < selectors.length; i++) {
        try {
          var candidates = document.querySelectorAll(selectors[i]);
          for (var j = 0; j < candidates.length; j++) {
            var unwrapped = unwrapFillable(candidates[j]);
            if (!unwrapped) continue;
            if ((kind === 'country' || kind === 'region' || kind === 'postal') && !isAllowedGeoTarget(unwrapped, kind)) {
              continue;
            }

            var tag = String(unwrapped.tagName || '').toLowerCase();
            if (tag === 'input') {
              var type = String(unwrapped.type || '').toLowerCase();
              if (type === 'hidden') continue;
            }

            var score = scoreCandidate(unwrapped);
            considered += 1;
            if (score > bestScore) {
              bestScore = score;
              best = unwrapped;
            }
            if (isVisible(unwrapped) && score > bestVisibleScore) {
              bestVisibleScore = score;
              bestVisible = unwrapped;
            }
          }
        } catch (e) {}
      }

      if ((kind === 'country' || kind === 'region' || kind === 'postal') && bestVisible) {
        best = bestVisible;
        bestScore = bestVisibleScore;
      }

      if ((kind === 'country' || kind === 'region' || kind === 'postal')) {
        if ((!best || !isVisible(best))) {
          var fallbackGeo = findGeoFallbackField(kind);
          if (fallbackGeo && isVisible(fallbackGeo)) {
            best = fallbackGeo;
            bestScore = scoreCandidate(best);
          }
        }
      }
      if (kind === 'country' || kind === 'region' || kind === 'postal') {
        postDebug('query_pick', {
          fieldKind: kind,
          selectors: selectors,
          considered: considered,
          bestScore: bestScore,
          chosen: describeElement(best)
        });
      }
      return best;
    }

    function getFieldHint(el) {
      if (!el) return '';
      var parts = [];
      var name = (el.name || '').toLowerCase();
      var id = (el.id || '').toLowerCase();
      var placeholder = (el.placeholder || '').toLowerCase();
      var autocomplete = (el.getAttribute && el.getAttribute('autocomplete')) || '';
      var aria = (el.getAttribute && el.getAttribute('aria-label')) || '';
      if (name) parts.push(name);
      if (id) parts.push(id);
      if (placeholder) parts.push(placeholder);
      if (autocomplete) parts.push(String(autocomplete).toLowerCase());
      if (aria) parts.push(String(aria).toLowerCase());

      if (id) {
        try {
          var label = document.querySelector('label[for="' + id.replace(/"/g, '\\"') + '"]');
          if (label && label.textContent) parts.push(label.textContent.toLowerCase());
        } catch (e) {}
      }
      try {
        var closestLabel = el.closest && el.closest('label');
        if (closestLabel && closestLabel.textContent) parts.push(closestLabel.textContent.toLowerCase());
      } catch (e) {}

      return parts.join(' ');
    }

    function fieldMatchesKeywords(el, keywords) {
      var hint = getFieldHint(el);
      for (var i = 0; i < keywords.length; i++) {
        if (hint.indexOf(keywords[i]) >= 0) return true;
      }
      return false;
    }

    function hintMatchesWord(hint, word) {
      if (!hint || !word) return false;
      var escaped = String(word).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
      try {
        return new RegExp('(^|[^a-z0-9])' + escaped + '([^a-z0-9]|$)').test(hint);
      } catch (e) {
        return hint.indexOf(word) >= 0;
      }
    }

    function geoHintScore(el, fieldKind) {
      var hint = getFieldHint(el);
      var score = 0;

      if (fieldKind === 'country') {
        if (hintMatchesWord(hint, 'country')) score += 3;
        if (hint.indexOf('countrycode') >= 0 || hint.indexOf('country code') >= 0 || hint.indexOf('country-name') >= 0) score += 2;
        if (hint.indexOf('autocomplete country') >= 0 || hint.indexOf('autocomplete=country') >= 0) score += 2;
      } else if (fieldKind === 'region') {
        if (hintMatchesWord(hint, 'province')) score += 3;
        if (hintMatchesWord(hint, 'state')) score += 3;
        if (hint.indexOf('stateprovince') >= 0 || hint.indexOf('state/province') >= 0) score += 2;
        if (hint.indexOf('address-level1') >= 0 || hint.indexOf('autocomplete address-level1') >= 0) score += 3;
      } else if (fieldKind === 'postal') {
        if (hintMatchesWord(hint, 'postal')) score += 3;
        if (hintMatchesWord(hint, 'zip')) score += 3;
        if (hint.indexOf('postcode') >= 0 || hint.indexOf('postal-code') >= 0) score += 2;
      }

      return score;
    }

    function isAllowedGeoTarget(el, fieldKind) {
      if (!el) return false;
      var tag = String(el.tagName || '').toLowerCase();
      if (tag === 'textarea') return false;

      if (el.disabled || el.readOnly) return false;

      if (tag === 'select' || isCustomSelectable(el)) {
        // Some forms wire a hidden select as the source of truth and mirror it in custom UI.
        // Allow it, but downstream selection logic keeps strict scoring.
        if (!isVisible(el) && fieldKind === 'postal') return false;
        return true;
      }

      if (!isVisible(el)) return false;

      if (!isInputLike(el)) return false;
      if (fieldKind === 'region') {
        // Region text inputs are only safe when explicitly tagged as address-level1/state/province.
        return geoHintScore(el, fieldKind) >= 3;
      }
      return geoHintScore(el, fieldKind) >= 2;
    }

    function findGeoFallbackField(fieldKind) {
      var nodes = document.querySelectorAll('select, input:not([type="hidden"]), [role="combobox"], [aria-haspopup="listbox"]');
      var best = null;
      var bestScore = -9999;

      var keywords = fieldKind === 'country'
        ? ['country', 'countrycode', 'country code', 'country-name']
        : fieldKind === 'region'
          ? ['province', 'state', 'region', 'county', 'stateprovince', 'address-level1']
          : ['postal', 'zip', 'postcode', 'postal code', 'address-level2', 'address-level3', 'postal-code'];

      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        if (!(node instanceof Element)) continue;
        var el = unwrapFillable(node);
        if (!el) continue;
        if (!isAllowedGeoTarget(el, fieldKind)) continue;
        if (!fieldMatchesKeywords(el, keywords)) continue;

        var score = 0;
        var tag = String(el.tagName || '').toLowerCase();
        if (tag === 'select') score += 7;
        if (isCustomSelectable(el)) score += 6;
        if (isInputLike(el)) score += 4;

        score += geoHintScore(el, fieldKind);

        if (score > bestScore) {
          best = el;
          bestScore = score;
        }
      }

      if (best) {
        postDebug('geo_fallback_pick', {
          fieldKind: fieldKind,
          chosen: describeElement(best),
          score: bestScore
        });
      }
      return best;
    }

    function getCurrentValue(el) {
      if (!el) return '';
      var tag = String(el.tagName || '').toLowerCase();
      if (tag === 'select') {
        if (el.value) return String(el.value);
        if (el.selectedIndex != null && el.selectedIndex >= 0 && el.options && el.options[el.selectedIndex]) {
          return String(el.options[el.selectedIndex].text || '');
        }
        return '';
      }
      if (typeof el.value === 'string') return el.value;
      if (el.isContentEditable) return String(el.textContent || '');
      var aria = el.getAttribute ? el.getAttribute('aria-label') : '';
      return String(aria || '');
    }

    function isPlaceholderValue(value) {
      var normalized = normalize(value);
      return normalized === 'select' || normalized === 'select one' || normalized === 'choose' || normalized === 'please select';
    }

    function getValuesToTry(action) {
      if (!action) return [];

      var valuesToTry = Array.isArray(action.valuesToTry) && action.valuesToTry.length
        ? action.valuesToTry
        : [action.value || ''];

      return valuesToTry
        .map(function(v) { return String(v == null ? '' : v).trim(); })
        .filter(function(v) { return v.length > 0; });
    }

    function valueMatchesAny(currentRaw, valuesToTry) {
      var current = normalize(currentRaw);
      if (!current) return false;
      var currentCompact = normalizeCompact(currentRaw);

      for (var i = 0; i < valuesToTry.length; i++) {
        var candidate = valuesToTry[i];
        var candidateNorm = normalize(candidate);
        var candidateCompact = normalizeCompact(candidate);
        if (!candidateNorm) continue;
        if (current === candidateNorm) return true;
        if (candidateCompact && currentCompact === candidateCompact) return true;
        if (candidateNorm.length >= 4 && current.indexOf(candidateNorm) >= 0) return true;
      }
      return false;
    }

    function containsDeniedRuntimeToken(raw) {
      var hint = normalize(String(raw || ''));
      if (!hint) return false;
      return (
        hint.indexOf('signature') >= 0 ||
        hint.indexOf('attest') >= 0 ||
        hint.indexOf('certif') >= 0 ||
        hint.indexOf('consent') >= 0 ||
        hint.indexOf('agreement') >= 0 ||
        hint.indexOf('terms') >= 0 ||
        hint.indexOf('acknowledg') >= 0 ||
        hint.indexOf('declaration') >= 0 ||
        hint.indexOf('payment') >= 0 ||
        hint.indexOf('credit card') >= 0 ||
        hint.indexOf('debit card') >= 0 ||
        hint.indexOf('card number') >= 0 ||
        hint.indexOf('cvv') >= 0 ||
        hint.indexOf('cvc') >= 0 ||
        hint.indexOf('routing') >= 0 ||
        hint.indexOf('bank account') >= 0
      );
    }

    function isDeniedElement(el, action) {
      if (!el) return false;
      var tag = String(el.tagName || '').toLowerCase();
      var type = normalize((el.type || ''));
      if (type === 'checkbox' || type === 'radio') return true;
      if (tag === 'input' && (type === 'submit' || type === 'button' || type === 'file' || type === 'hidden')) return true;

      var sourceKey = action && action.id ? action.id : '';
      if (containsDeniedRuntimeToken(sourceKey)) return true;

      var hint = getFieldHint(el);
      return containsDeniedRuntimeToken(hint);
    }

    function markActionFailed(action, reason, el, valuesToTry) {
      if (!action || !action.id) return;
      state.failedActionIds[action.id] = true;
      postDebug('field_register_failed', {
        actionId: action.id,
        reason: reason || 'unknown',
        fieldKind: action.fieldKind || 'generic',
        element: describeElement(el),
        currentValue: shortText(getCurrentValue(el)),
        valuesToTry: (valuesToTry || []).slice(0, 6)
      });
    }

    function queueRegistrationCheck(action, el, valuesToTry) {
      if (!action || !action.id) return;
      if (!el) return;
      trackTimer(setTimeout(function() {
        try {
          if (!el || !el.isConnected) return;
          var current = getCurrentValue(el);
          if (!valueMatchesAny(current, valuesToTry)) {
            markActionFailed(action, 'value_not_persisted', el, valuesToTry);
          }
        } catch (e) {
          markActionFailed(action, 'value_read_error', el, valuesToTry);
        }
      }, 180));
    }

    function markGeoSettled(el) {
      try {
        if (el && typeof el.setAttribute === 'function') {
          el.setAttribute('data-claimly-geo-settled', '1');
        }
      } catch (e) {}
    }

    function isGeoSettled(el) {
      try {
        return !!(el && typeof el.getAttribute === 'function' && el.getAttribute('data-claimly-geo-settled') === '1');
      } catch (e) {
        return false;
      }
    }

    function shouldKeepExistingValue(el, fieldKind, valuesToTry) {
      if (wasUserEdited(el)) return true;

      var currentRaw = getCurrentValue(el);
      var current = normalize(currentRaw);
      if (!current) return false;
      if (isPlaceholderValue(current)) return false;

      var currentCompact = normalizeCompact(currentRaw);
      for (var i = 0; i < valuesToTry.length; i++) {
        var attempted = valuesToTry[i];
        var attemptedNorm = normalize(attempted);
        var attemptedCompact = normalizeCompact(attempted);
        if (!attemptedNorm) continue;
        if (current === attemptedNorm || (attemptedCompact && currentCompact === attemptedCompact)) {
          if (fieldKind === 'country' || fieldKind === 'region') {
            markGeoSettled(el);
          }
          return true;
        }
      }

      // Some region/country widgets render combined labels like "AB - Alberta".
      // Accept only stronger text matches to avoid short-code false positives.
      if (fieldKind === 'country' || fieldKind === 'region') {
        for (var k = 0; k < valuesToTry.length; k++) {
          var relaxed = normalize(valuesToTry[k]);
          if (!relaxed || relaxed.length < 4) continue;
          if (current.indexOf(relaxed) >= 0) {
            markGeoSettled(el);
            return true;
          }
        }
      }

      if (String(el.tagName || '').toLowerCase() === 'select' && (fieldKind === 'country' || fieldKind === 'region')) {
        if (typeof el.selectedIndex === 'number' && el.selectedIndex <= 0) {
          return false;
        }
      }

      if (fieldKind === 'country' || fieldKind === 'region') {
        // Once geo matched at least once, do not fight later user edits.
        if (isGeoSettled(el)) return true;

        // For geo fields, do not keep a non-matching default because it can
        // break dependent inputs like postal/zip formatting.
        return false;
      }

      // Do not clobber a non-empty user-entered value.
      return true;
    }

    function scoreAgainstAlternates(candidateValue, valuesToTry) {
      var valueNorm = normalize(candidateValue);
      var valueCompact = normalizeCompact(candidateValue);
      var best = -1;

      for (var i = 0; i < valuesToTry.length; i++) {
        var alt = valuesToTry[i];
        var altNorm = normalize(alt);
        var altCompact = normalizeCompact(alt);
        if (!altNorm) continue;

        if (valueNorm === altNorm || (altCompact && valueCompact === altCompact)) {
          best = Math.max(best, 300 - i);
          continue;
        }

        if (valueNorm && altNorm && (valueNorm.indexOf(altNorm) >= 0 || altNorm.indexOf(valueNorm) >= 0)) {
          best = Math.max(best, 220 - i);
          continue;
        }

        if (valueCompact && altCompact && (valueCompact.indexOf(altCompact) >= 0 || altCompact.indexOf(valueCompact) >= 0)) {
          best = Math.max(best, 180 - i);
        }
      }

      return best;
    }

    function hasStrongTokenMatch(candidateValue, valuesToTry) {
      var valueNorm = normalize(candidateValue);
      if (!valueNorm) return false;

      for (var i = 0; i < valuesToTry.length; i++) {
        var altNorm = normalize(valuesToTry[i]);
        if (!altNorm || altNorm.length < 4) continue;
        if (valueNorm === altNorm) return true;

        var escaped = String(altNorm)
          .replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
          .replace(/\s+/g, '\\s+');
        try {
          var tokenRegex = new RegExp('(^|[^a-z0-9])' + escaped + '([^a-z0-9]|$)');
          if (tokenRegex.test(valueNorm)) return true;
        } catch (e) {
          if (valueNorm.indexOf(altNorm) >= 0) return true;
        }
      }

      return false;
    }

    function setSelectValue(el, valuesToTry, action) {
      if (!el || !el.options || !el.options.length) return false;
      var selectKind = action && action.fieldKind ? action.fieldKind : 'generic';
      var hiddenGeoSelect = (selectKind === 'country' || selectKind === 'region' || selectKind === 'postal') && !isVisible(el);

      if (selectKind === 'region') {
        postDebug('region_values_to_try', {
          element: describeElement(el),
          valuesToTry: valuesToTry.slice(0, 20),
          optionsCount: el.options.length
        });
      }

      var bestOptionIndex = -1;
      var bestScore = -1;

      for (var i = 0; i < el.options.length; i++) {
        var option = el.options[i];
        var score = Math.max(
          scoreAgainstAlternates(option.value || '', valuesToTry),
          scoreAgainstAlternates(option.text || option.textContent || '', valuesToTry)
        );

        if (score > bestScore) {
          bestScore = score;
          bestOptionIndex = i;
        }
      }

      if (bestOptionIndex < 0 || bestScore < 0) {
        var failKind = selectKind;
        if (failKind === 'country' || failKind === 'region' || failKind === 'postal') {
          var optionPreview = [];
          for (var j = 0; j < el.options.length && j < 14; j++) {
            var op = el.options[j];
            optionPreview.push({
              value: shortText(op.value || ''),
              text: shortText(op.text || op.textContent || '')
            });
          }
          postDebug('select_no_match', {
            fieldKind: failKind,
            element: describeElement(el),
            valuesToTry: valuesToTry.slice(0, 12),
            optionsPreview: optionPreview
          });
        }
        return false;
      }

      if (hiddenGeoSelect) {
        // Hidden selects are accepted only with high-confidence match.
        var hiddenThreshold = selectKind === 'region' ? 290 : 280;
        if (bestScore < hiddenThreshold) {
          if (selectKind === 'region' && bestOptionIndex >= 0 && bestScore >= 220) {
            var originalScore = bestScore;
            var bestOption = el.options[bestOptionIndex];
            var candidateLabel = ((bestOption && (bestOption.text || bestOption.textContent)) || '') + ' ' + ((bestOption && bestOption.value) || '');
            if (hasStrongTokenMatch(candidateLabel, valuesToTry)) {
              // Treat "AB - Alberta" style option labels as high-confidence for hidden region selects.
              bestScore = Math.max(bestScore, hiddenThreshold);
              postDebug('select_hidden_relaxed_accept', {
                fieldKind: selectKind,
                element: describeElement(el),
                candidateLabel: shortText(candidateLabel),
                originalScore: originalScore
              });
            } else {
              postDebug('select_hidden_skip', {
                fieldKind: selectKind,
                element: describeElement(el),
                bestScore: bestScore,
                threshold: hiddenThreshold
              });
              return false;
            }
          } else {
            postDebug('select_hidden_skip', {
              fieldKind: selectKind,
              element: describeElement(el),
              bestScore: bestScore,
              threshold: hiddenThreshold
            });
            return false;
          }
        }
      }

      if (selectKind === 'region' && bestScore < 260) {
        postDebug('select_weak_match', {
          fieldKind: selectKind,
          element: describeElement(el),
          bestScore: bestScore,
          valuesToTry: valuesToTry.slice(0, 12)
        });
        return false;
      }

      el.selectedIndex = bestOptionIndex;
      var selected = el.options[bestOptionIndex];
      if (selected && typeof selected.value === 'string') {
        setNativeValue(el, selected.value);
      }
      dispatchCommonEvents(el);
      var okKind = selectKind;
      if (okKind === 'country' || okKind === 'region' || okKind === 'postal') {
        postDebug('select_match', {
          fieldKind: okKind,
          element: describeElement(el),
          selectedIndex: bestOptionIndex,
          selectedValue: shortText((selected && selected.value) || ''),
          selectedText: shortText((selected && (selected.text || selected.textContent)) || ''),
          bestScore: bestScore
        });
      }
      return true;
    }

    function setInputValue(el, fieldKind, valuesToTry) {
      if (!isInputLike(el)) return false;

      var type = normalize((el.type || 'text'));
      var picked = valuesToTry[0] || '';
      var previousValue = '';
      try {
        previousValue = String(getCurrentValue(el) || '');
      } catch (e) {}

      if (type === 'email') {
        for (var i = 0; i < valuesToTry.length; i++) {
          if (valuesToTry[i].indexOf('@') >= 0) {
            picked = valuesToTry[i];
            break;
          }
        }
      } else if (type === 'tel' || fieldKind === 'phone') {
        for (var j = 0; j < valuesToTry.length; j++) {
          var digits = valuesToTry[j].replace(/\D+/g, '');
          if (digits.length >= 10) {
            picked = valuesToTry[j];
            break;
          }
        }
      }

      if (!setNativeValue(el, picked)) return false;
      syncReactValueTracker(el, previousValue);
      try {
        if (typeof el.defaultValue === 'string' || typeof el.defaultValue === 'number') {
          el.defaultValue = picked;
        }
      } catch (e) {}
      try {
        if (typeof el.setAttribute === 'function') {
          el.setAttribute('value', picked);
        }
      } catch (e) {}
      dispatchCommonEvents(el);
      return true;
    }

    function setContentEditableValue(el, valuesToTry) {
      if (!el || !el.isContentEditable) return false;
      el.textContent = valuesToTry[0] || '';
      dispatchCommonEvents(el);
      return true;
    }

    function clickElement(el) {
      if (!el) return;
      try {
        if (typeof el.focus === 'function') el.focus();
      } catch (e) {}
      try {
        if (typeof el.click === 'function') {
          el.click();
          return;
        }
      } catch (e) {}

      dispatch(el, 'mousedown');
      dispatch(el, 'mouseup');
      dispatch(el, 'click');
    }

    function isLikelyOptionNode(node) {
      if (!node || !(node instanceof Element)) return false;

      var tag = String(node.tagName || '').toLowerCase();
      if (tag === 'option') return true;

      if (node.getAttribute) {
        var role = normalize(node.getAttribute('role') || '');
        if (
          role === 'option' ||
          role === 'menuitem' ||
          role === 'menuitemradio' ||
          role === 'menuitemcheckbox' ||
          role === 'listitem'
        ) {
          return true;
        }

        if (
          node.hasAttribute('data-value') ||
          node.hasAttribute('data-label') ||
          node.hasAttribute('aria-selected')
        ) {
          return true;
        }
      }

      var className = normalize(String(node.className || ''));
      if (className.indexOf('option') >= 0 || className.indexOf('dropdown-item') >= 0 || className.indexOf('menu-item') >= 0) {
        return true;
      }

      var parent = node.parentElement;
      if (!parent) return false;

      var parentTag = String(parent.tagName || '').toLowerCase();
      if (parentTag === 'select' || parentTag === 'ul' || parentTag === 'ol') return true;

      if (parent.getAttribute) {
        var parentRole = normalize(parent.getAttribute('role') || '');
        if (parentRole === 'listbox' || parentRole === 'menu') return true;
      }

      var parentClass = normalize(String(parent.className || ''));
      if (parentClass.indexOf('list') >= 0 || parentClass.indexOf('menu') >= 0 || parentClass.indexOf('dropdown') >= 0) {
        return true;
      }

      return false;
    }

    function findBestOptionNode(valuesToTry) {
      var nodes = document.querySelectorAll('[role="option"], option, [data-value], [data-label], [aria-selected], [class*="option"], [class*="Option"], li, button, div');
      var bestNode = null;
      var bestScore = -1;
      var fallbackNode = null;
      var fallbackScore = -1;

      for (var i = 0; i < nodes.length; i++) {
        var node = nodes[i];
        if (!(node instanceof Element)) continue;
        if (!isVisible(node)) continue;

        var label = '';
        if (node.getAttribute) {
          label += ' ' + (node.getAttribute('aria-label') || '');
          label += ' ' + (node.getAttribute('data-label') || '');
          label += ' ' + (node.getAttribute('data-value') || '');
          label += ' ' + (node.getAttribute('value') || '');
        }
        label += ' ' + (node.textContent || '');
        if (normalize(label).length === 0) continue;

        var score = scoreAgainstAlternates(label, valuesToTry);
        if (score > fallbackScore) {
          fallbackScore = score;
          fallbackNode = node;
        }

        if (!isLikelyOptionNode(node)) continue;
        if (score > bestScore) {
          bestScore = score;
          bestNode = node;
        }
      }

      if (bestScore >= 0) return bestNode;
      if (fallbackScore >= 220) return fallbackNode;
      return null;
    }

    function tryCustomSelectable(el, valuesToTry, action) {
      if (!el) return false;

      clickElement(el);

      var attemptPick = function() {
        var option = findBestOptionNode(valuesToTry);
        if (!option) {
          var missKind = action && action.fieldKind ? action.fieldKind : 'generic';
          if (missKind === 'country' || missKind === 'region' || missKind === 'postal') {
            postDebug('custom_no_match', {
              fieldKind: missKind,
              element: describeElement(el),
              valuesToTry: valuesToTry.slice(0, 12)
            });
          }
          return false;
        }
        clickElement(option);
        dispatchCommonEvents(el);
        var hitKind = action && action.fieldKind ? action.fieldKind : 'generic';
        if (hitKind === 'country' || hitKind === 'region' || hitKind === 'postal') {
          postDebug('custom_match', {
            fieldKind: hitKind,
            element: describeElement(el),
            optionLabel: shortText(option.textContent || (option.getAttribute && option.getAttribute('aria-label')) || '')
          });
        }
        return true;
      };

      if (attemptPick()) return true;

      trackTimer(setTimeout(attemptPick, 140));
      trackTimer(setTimeout(attemptPick, 360));
      trackTimer(setTimeout(attemptPick, 800));
      return true;
    }

    function tryApplyAction(action) {
      if (!action || !action.selectors || !action.selectors.length) return false;
      if (action.id && state.failedActionIds[action.id]) return false;

      var el = queryFirst(action.selectors, action);
      if (!el) {
        var emptyKind = action.fieldKind || 'generic';
        if (emptyKind === 'country' || emptyKind === 'region' || emptyKind === 'postal') {
          postDebug('target_not_found', {
            fieldKind: emptyKind,
            selectors: action.selectors
          });
        }
        return false;
      }

      var valuesToTry = getValuesToTry(action);
      if (!valuesToTry.length) return false;
      if (isDeniedElement(el, action)) {
        if (action && action.id) state.failedActionIds[action.id] = true;
        postDebug('field_blocked_denylist', {
          actionId: action && action.id ? action.id : '',
          fieldKind: action && action.fieldKind ? action.fieldKind : 'generic',
          element: describeElement(el)
        });
        return false;
      }

      if (shouldKeepExistingValue(el, action.fieldKind || 'generic', valuesToTry)) {
        var keepKind = action.fieldKind || 'generic';
        if (keepKind === 'country' || keepKind === 'region' || keepKind === 'postal') {
          postDebug('skip_keep_existing', {
            fieldKind: keepKind,
            element: describeElement(el),
            currentValue: shortText(getCurrentValue(el))
          });
        }
        return true;
      }

      var tag = String(el.tagName || '').toLowerCase();

      if (tag === 'select') {
        if (setSelectValue(el, valuesToTry, action)) {
          queueRegistrationCheck(action, el, valuesToTry);
          return true;
        }
      }

      if (setInputValue(el, action.fieldKind || 'generic', valuesToTry)) {
        queueRegistrationCheck(action, el, valuesToTry);
        var geoKind = action.fieldKind || 'generic';
        if (geoKind === 'country' || geoKind === 'region') {
          if (isCustomSelectable(el)) {
            tryCustomSelectable(el, valuesToTry, action);
          } else {
            var option = findBestOptionNode(valuesToTry);
            if (option) clickElement(option);
          }
        }
        return true;
      }
      if (setContentEditableValue(el, valuesToTry)) {
        queueRegistrationCheck(action, el, valuesToTry);
        return true;
      }

      if (isCustomSelectable(el)) {
        return tryCustomSelectable(el, valuesToTry, action);
      }

      // Last fallback for wrapper nodes containing custom/selectable widgets.
      if (el.querySelector) {
        var nested = el.querySelector('select, input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, [contenteditable="true"], [role="combobox"], [aria-haspopup="listbox"]');
        if (nested) {
          if (String(nested.tagName || '').toLowerCase() === 'select' && setSelectValue(nested, valuesToTry, action)) {
            queueRegistrationCheck(action, nested, valuesToTry);
            return true;
          }
          if (setInputValue(nested, action.fieldKind || 'generic', valuesToTry)) {
            queueRegistrationCheck(action, nested, valuesToTry);
            return true;
          }
          if (setContentEditableValue(nested, valuesToTry)) {
            queueRegistrationCheck(action, nested, valuesToTry);
            return true;
          }
          if (isCustomSelectable(nested)) return tryCustomSelectable(nested, valuesToTry, action);
        }
      }

      return false;
    }

    function isActionSatisfied(action) {
      if (!action || !action.selectors || !action.selectors.length) return true;
      if (action.id && state.failedActionIds[action.id]) return true;
      var el = queryFirst(action.selectors, action);
      if (!el) return true;

      var valuesToTry = getValuesToTry(action);
      if (!valuesToTry.length) return true;

      return shouldKeepExistingValue(el, action.fieldKind || 'generic', valuesToTry);
    }

    function runPass() {
      var geoPending = false;
      var hasGeoActions = false;
      var nowMs = Date.now();

      for (var i = 0; i < actions.length; i++) {
        if (actions[i] && (actions[i].fieldKind === 'country' || actions[i].fieldKind === 'region')) {
          hasGeoActions = true;
          try {
            tryApplyAction(actions[i]);
          } catch (e) {}
        }
      }

      for (var j = 0; j < actions.length; j++) {
        if (actions[j] && (actions[j].fieldKind === 'country' || actions[j].fieldKind === 'region')) {
          try {
            if (!isActionSatisfied(actions[j])) geoPending = true;
          } catch (e) {
            geoPending = true;
          }
        }
      }

      for (var k = 0; k < actions.length; k++) {
        var midKind = actions[k] && actions[k].fieldKind;
        if (midKind === 'country' || midKind === 'region' || midKind === 'postal') continue;
        try {
          tryApplyAction(actions[k]);
        } catch (e) {}
      }

      if (!geoPending) {
        state.geoRetryCount = 0;
        if (!hasGeoActions) {
          state.geoReadyAt = nowMs;
        } else if (!state.geoReadyAt) {
          state.geoReadyAt = nowMs;
        }

        var geoSettledForMs = nowMs - state.geoReadyAt;
        if (!hasGeoActions || geoSettledForMs >= 700) {
          for (var p = 0; p < actions.length; p++) {
            if (actions[p] && actions[p].fieldKind === 'postal') {
              try {
                tryApplyAction(actions[p]);
              } catch (e) {}
            }
          }
        } else {
          if (!singlePassMode) {
            schedulePass(220);
          }
        }
      } else if (state.geoRetryCount < 16) {
        state.geoReadyAt = 0;
        state.geoRetryCount += 1;
        if (!singlePassMode) {
          schedulePass(280);
        }
      }
    }

    function schedulePass(delayMs) {
      trackTimer(setTimeout(runPass, delayMs));
    }

    if (singlePassMode) {
      runPass();
    } else {
      schedulePass(0);
      schedulePass(450);
      schedulePass(1200);
      schedulePass(2600);

      var mutationDebounceTimer = null;
      if (typeof MutationObserver !== 'undefined') {
        var root = document.documentElement || document.body;
        if (root) {
          state.observer = new MutationObserver(function() {
            if (mutationDebounceTimer) {
              clearTimeout(mutationDebounceTimer);
            }
            mutationDebounceTimer = setTimeout(function() {
              mutationDebounceTimer = null;
              runPass();
            }, 180);
          });

          state.observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
          });

          trackTimer(setTimeout(function() {
            if (mutationDebounceTimer) {
              clearTimeout(mutationDebounceTimer);
              mutationDebounceTimer = null;
            }
            if (state.observer) {
              try { state.observer.disconnect(); } catch (e) {}
              state.observer = null;
            }
          }, 9000));
        }
      }

      state.focusHandler = function() {
        schedulePass(80);
      };
      document.addEventListener('focusin', state.focusHandler, true);

      state.trustedInputHandler = function(event) {
        if (!event || event.isTrusted !== true) return;
        var target = event && event.target ? unwrapFillable(event.target) : null;
        if (!target) return;
        if (!isInputLike(target) && String(target.tagName || '').toLowerCase() !== 'select' && !target.isContentEditable && !isCustomSelectable(target)) return;
        markUserEdited(target);
      };
      document.addEventListener('input', state.trustedInputHandler, true);

      state.trustedChangeHandler = function(event) {
        if (!event || event.isTrusted !== true) return;
        var target = event && event.target ? unwrapFillable(event.target) : null;
        if (!target) return;
        if (!isInputLike(target) && String(target.tagName || '').toLowerCase() !== 'select' && !target.isContentEditable && !isCustomSelectable(target)) return;
        markUserEdited(target);
      };
      document.addEventListener('change', state.trustedChangeHandler, true);

      state.trustedKeydownHandler = function(event) {
        if (!event || event.isTrusted !== true) return;
        var key = String(event.key || '').toLowerCase();
        if (key !== 'backspace' && key !== 'delete') return;
        var target = event && event.target ? unwrapFillable(event.target) : null;
        if (!target) return;
        if (!isInputLike(target) && !target.isContentEditable) return;
        markUserEdited(target);
      };
      document.addEventListener('keydown', state.trustedKeydownHandler, true);

      state.readystatechangeHandler = function() {
        if (document.readyState === 'interactive' || document.readyState === 'complete') {
          schedulePass(50);
        }
      };
      document.addEventListener('readystatechange', state.readystatechangeHandler);

      state.loadHandler = function() {
        schedulePass(50);
        schedulePass(600);
      };
      window.addEventListener('load', state.loadHandler);
    }
  } catch (err) {}
})();
`;
}

/**
 * Generates a script that attaches listeners to form fields mapped to secrets
 * (adapter-defined + heuristic). When the user fills those fields, the value
 * is posted to React Native and saved to the vault.
 */
export function generateCaptureScript(step: Step): string {
  const chunks: string[] = [];
  const seenTypes = new Set<string>();
  const profileSelectorsByKey = new Map<string, string[]>();

  // 1) Adapter-defined secret/profile fields (with multiple targets).
  if (step.prefill_actions?.length) {
    for (const action of step.prefill_actions) {
      if (action.value.source === "profile") {
        const normalizedProfileKey = normalizeProfileKey(action.value.key || "");
        if (!isCapturableProfileKey(normalizedProfileKey)) continue;

        const targets = getTargets(action);
        const selectors = uniqueValues(
          targets
            .map((target) => targetToSelector(target))
            .filter((selector) => selector.length > 0),
        );
        if (selectors.length === 0) continue;

        const existingSelectors = profileSelectorsByKey.get(normalizedProfileKey) || [];
        profileSelectorsByKey.set(normalizedProfileKey, uniqueValues([...existingSelectors, ...selectors]));
        continue;
      }

      if (action.value.source !== "secret") continue;

      const secretType = action.value.key || action.value.type || "";
      if (!secretType || seenTypes.has(secretType)) continue;

      const targets = getTargets(action);
      const selectors = uniqueValues(
        targets
          .map((target) => targetToSelector(target))
          .filter((selector) => selector.length > 0),
      );
      if (selectors.length === 0) continue;

      seenTypes.add(secretType);
      const safeSelectorsJson = JSON.stringify(selectors);
      const safeSecretType = JSON.stringify(secretType);

      chunks.push(`
(function(){
  var selectors = ${safeSelectorsJson};
  var secretType = ${safeSecretType};

  function bindOne(el) {
    if (!el || el.__claimlyCaptureBound) return;
    el.__claimlyCaptureBound = true;

    function send(event) {
      if (!event || event.isTrusted !== true) return;
      var tag = String(el.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea') return;
      var type = String(el.type || '').toLowerCase();
      if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'checkbox' || type === 'radio' || type === 'file') return;
      if (el.disabled) return;
      if (!el.__claimlySecretTouched) return;
      var value = (el.value || '').trim();
      if (!value) return;
      var lower = value.toLowerCase();
      if (lower === 'unknown' || lower === 'n/a' || lower === 'na' || lower === 'none' || lower === 'null' || lower === 'select' || lower === 'select one' || lower === 'choose' || lower === 'choose one' || lower === 'please select') return;
      try {
        var payload = { type: 'CLAIMLY_CAPTURE_SECRET', secretType: secretType, value: value, userInput: true };
        if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      } catch (e) {}
    }

    function markTouched(event) {
      if (!event || event.isTrusted !== true) return;
      el.__claimlySecretTouched = true;
    }

    el.addEventListener('input', markTouched);
    el.addEventListener('change', markTouched);
    el.addEventListener('keyup', markTouched);
    el.addEventListener('change', send);
    el.addEventListener('blur', send);
  }

  for (var i = 0; i < selectors.length; i++) {
    try {
      var list = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < list.length; j++) {
        bindOne(list[j]);
      }
    } catch (e) {}
  }
})();
`);
    }
  }

  // 2) Adapter-defined profile fields.
  for (const [profileKey, selectors] of profileSelectorsByKey.entries()) {
    if (selectors.length === 0) continue;
    const safeSelectorsJson = JSON.stringify(selectors);
    const safeProfileKey = JSON.stringify(profileKey);

    chunks.push(`
(function(){
  var selectors = ${safeSelectorsJson};
  var profileKey = ${safeProfileKey};

  function bindOne(el) {
    if (!el || el.__claimlyProfileCaptureBound) return;
    el.__claimlyProfileCaptureBound = true;

    function send() {
      var value = (el.value || '').trim();
      if (!value) return;
      try {
        var payload = { type: 'CLAIMLY_CAPTURE_PROFILE', profileKey: profileKey, value: value };
        payload.userInput = true;
        if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      } catch (e) {}
    }

    el.addEventListener('change', send);
    el.addEventListener('blur', send);
  }

  for (var i = 0; i < selectors.length; i++) {
    try {
      var list = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < list.length; j++) {
        bindOne(list[j]);
      }
    } catch (e) {}
  }
})();
`);
  }

  // 3) Heuristic secret capture expands beyond adapter-specific mappings.
  // Runtime validation still filters weak/placeholder values before vault writes.
  chunks.push(getHeuristicCaptureScript());
  // 4) Heuristic: detect likely profile fields by name/id/placeholder/label.
  chunks.push(getHeuristicProfileCaptureScript());

  return chunks.join("");
}

const CAPTURABLE_PROFILE_KEYS = new Set([
  "identity.first_name",
  "identity.last_name",
  "contact.email",
  "contact.phone",
  "address.street1",
  "address.city",
  "address.region",
  "address.postal_code",
  "address.country",
]);

function isCapturableProfileKey(key: string): boolean {
  return CAPTURABLE_PROFILE_KEYS.has(key);
}

/** Patterns: more specific first (pin before claim_id so netpass maps to pin). */
const HEURISTIC_SECRET_PATTERNS: { pattern: string; vaultType: string }[] = [
  { pattern: "vin|vehicle\\s*id|vehicleid", vaultType: "vin" },
  { pattern: "vin\\s*last|last\\s*7", vaultType: "vin_last7" },
  { pattern: "pin|passcode|password|netpass|skauth", vaultType: "pin" },
  { pattern: "claim\\s*id|claim\\s*number|unique\\s*id|member\\s*id|notice\\s*id|class\\s*member|cpt\\s*id|netuser", vaultType: "claim_id" },
  { pattern: "ssn|social\\s*security|last\\s*4", vaultType: "ssn_last4" },
  { pattern: "account\\s*number|acct\\s*num", vaultType: "account_number" },
];

function getHeuristicCaptureScript(): string {
  const patternsJson = JSON.stringify(
    HEURISTIC_SECRET_PATTERNS.map((pattern) => ({ pattern: pattern.pattern, vaultType: pattern.vaultType })),
  );

  return `
(function(){
  if (window.__claimlyHeuristicCaptureBound) return;
  window.__claimlyHeuristicCaptureBound = true;

  var patterns = ${patternsJson};

  function getLabel(el) {
    var name = (el.name || '').toLowerCase();
    var id = (el.id || '').toLowerCase();
    var placeholder = (el.placeholder || '').toLowerCase();
    var ariaLabel = (el.getAttribute && el.getAttribute('aria-label')) || '';
    if (typeof ariaLabel === 'string') ariaLabel = ariaLabel.toLowerCase();
    var labelEl = el.closest && el.closest('label');
    var labelText = labelEl && labelEl.textContent ? labelEl.textContent.toLowerCase() : '';
    return name + ' ' + id + ' ' + placeholder + ' ' + ariaLabel + ' ' + labelText;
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

  function trySend(el) {
    if (!el) return;
    var tag = String(el.tagName || '').toLowerCase();
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;

    var secretType = matchType(getLabel(el));
    if (!secretType) return;

    var value = (el.value || '').trim();
    if (!value) return;

    try {
      var payload = { type: 'CLAIMLY_CAPTURE_SECRET', secretType: secretType, value: value, userInput: true };
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function onFieldEvent(event) {
    if (!event || event.isTrusted !== true) return;
    var target = event && event.target ? event.target : null;
    trySend(target);
  }

  document.addEventListener('change', onFieldEvent, true);
  document.addEventListener('blur', onFieldEvent, true);
})();
`;
}

const HEURISTIC_PROFILE_PATTERNS: Array<{ pattern: string; profileKey: string }> = [
  { pattern: "first\\s*name|given\\s*name|fname", profileKey: "identity.first_name" },
  { pattern: "last\\s*name|family\\s*name|lname|surname", profileKey: "identity.last_name" },
  { pattern: "email|e-mail", profileKey: "contact.email" },
  { pattern: "phone|mobile|cell|telephone|tel", profileKey: "contact.phone" },
  { pattern: "street|address\\s*1|address\\s*line\\s*1|addr1", profileKey: "address.street1" },
  { pattern: "^city$|\\bcity\\b|town", profileKey: "address.city" },
  { pattern: "state|province|region|county", profileKey: "address.region" },
  { pattern: "zip|postal|postcode", profileKey: "address.postal_code" },
  { pattern: "country", profileKey: "address.country" },
];

function getHeuristicProfileCaptureScript(): string {
  const patternsJson = JSON.stringify(
    HEURISTIC_PROFILE_PATTERNS.map((pattern) => ({ pattern: pattern.pattern, profileKey: pattern.profileKey })),
  );

  return `
(function(){
  if (window.__claimlyHeuristicProfileCaptureBound) return;
  window.__claimlyHeuristicProfileCaptureBound = true;

  var patterns = ${patternsJson};
  var sensitiveBlock = /(pin|passcode|password|claim\\s*id|claim\\s*number|notice\\s*id|member\\s*id|unique\\s*id|ssn|social\\s*security|vin)/i;

  function getLabel(el) {
    var name = (el.name || '').toLowerCase();
    var id = (el.id || '').toLowerCase();
    var placeholder = (el.placeholder || '').toLowerCase();
    var ariaLabel = (el.getAttribute && el.getAttribute('aria-label')) || '';
    if (typeof ariaLabel === 'string') ariaLabel = ariaLabel.toLowerCase();
    var labelEl = el.closest && el.closest('label');
    var labelText = labelEl && labelEl.textContent ? labelEl.textContent.toLowerCase() : '';
    return name + ' ' + id + ' ' + placeholder + ' ' + ariaLabel + ' ' + labelText;
  }

  function matchKey(text) {
    if (!text) return null;
    if (sensitiveBlock.test(text)) return null;
    for (var i = 0; i < patterns.length; i++) {
      try {
        var re = new RegExp(patterns[i].pattern, 'i');
        if (re.test(text)) return patterns[i].profileKey;
      } catch (e) {}
    }
    return null;
  }

  function trySend(el) {
    if (!el) return;
    var tag = String(el.tagName || '').toLowerCase();
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
    var type = String(el.type || '').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'file') return;

    var profileKey = matchKey(getLabel(el));
    if (!profileKey) return;

    var value = (el.value || '').trim();
    if (!value) return;

    try {
      var payload = { type: 'CLAIMLY_CAPTURE_PROFILE', profileKey: profileKey, value: value, userInput: true };
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function onFieldEvent(event) {
    var target = event && event.target ? event.target : null;
    trySend(target);
  }

  document.addEventListener('change', onFieldEvent, true);
  document.addEventListener('blur', onFieldEvent, true);
})();
`;
}

/**
 * Captures a structural DOM snapshot (no field values).
 * Used to bootstrap adapter discovery from live WebView runs.
 */
export function generateAdapterSnapshotScript(): string {
  return `
(function() {
  try {
    var MAX_FIELDS = 260;
    var MAX_ACTIONS = 140;
    var MAX_OPTIONS = 20;
    var MAX_TEXT = 160;

    function clip(value, maxLen) {
      var n = typeof maxLen === "number" ? maxLen : MAX_TEXT;
      return String(value == null ? "" : value).replace(/\\s+/g, " ").trim().slice(0, n);
    }

    function esc(value) {
      var raw = String(value == null ? "" : value);
      if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(raw);
      return raw.replace(/[^a-zA-Z0-9_-]/g, "\\\\$&");
    }

    function attr(el, name) {
      try {
        return clip(el && el.getAttribute ? el.getAttribute(name) : "");
      } catch (e) {
        return "";
      }
    }

    function isVisible(el) {
      if (!el) return false;
      try {
        var st = window.getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden") return false;
      } catch (e) {}
      try {
        var rect = el.getBoundingClientRect();
        return rect && rect.width > 0 && rect.height > 0;
      } catch (e) {
        return false;
      }
    }

    function selectorFor(el) {
      if (!el || !el.tagName) return "";
      if (el.id) return "#" + esc(el.id);

      var parts = [];
      var node = el;
      var depth = 0;
      while (node && node.nodeType === 1 && depth < 5) {
        var tag = String(node.tagName || "").toLowerCase();
        if (!tag) break;

        var name = attr(node, "name");
        if (name && /^[a-zA-Z0-9_:-]+$/.test(name)) {
          parts.unshift(tag + '[name="' + name + '"]');
          break;
        }

        var part = tag;
        try {
          if (node.classList && node.classList.length) {
            for (var i = 0; i < node.classList.length; i++) {
              var c = node.classList[i];
              if (/^[a-zA-Z0-9_-]+$/.test(c)) {
                part += "." + c;
                break;
              }
            }
          }
        } catch (e) {}

        try {
          if (node.parentElement) {
            var sibs = [];
            for (var j = 0; j < node.parentElement.children.length; j++) {
              var child = node.parentElement.children[j];
              if (String(child.tagName || "").toLowerCase() === tag) sibs.push(child);
            }
            if (sibs.length > 1) {
              var index = sibs.indexOf(node);
              if (index >= 0) part += ":nth-of-type(" + String(index + 1) + ")";
            }
          }
        } catch (e) {}

        parts.unshift(part);
        node = node.parentElement;
        depth += 1;
      }
      return parts.join(" > ");
    }

    function labelFor(el) {
      if (!el) return "";
      try {
        var id = attr(el, "id");
        if (id) {
          var byFor = document.querySelector('label[for="' + esc(id) + '"]');
          if (byFor) return clip(byFor.textContent || "");
        }
      } catch (e) {}

      try {
        var wrap = el.closest ? el.closest("label") : null;
        if (wrap) return clip(wrap.textContent || "");
      } catch (e) {}

      return clip(attr(el, "aria-label") || el.placeholder || "");
    }

    var rawFields = [];
    try {
      rawFields = Array.prototype.slice.call(document.querySelectorAll("input, select, textarea"));
    } catch (e) {}

    var fields = [];
    for (var f = 0; f < rawFields.length && fields.length < MAX_FIELDS; f++) {
      var el = rawFields[f];
      var tag = String(el.tagName || "").toLowerCase();
      var type = tag === "input" ? clip(el.type || "text") : tag;
      var options = [];
      if (tag === "select" && el.options) {
        for (var o = 0; o < el.options.length && options.length < MAX_OPTIONS; o++) {
          var opt = el.options[o];
          options.push({
            value: clip(opt && opt.value ? opt.value : ""),
            text: clip(opt && (opt.text || opt.textContent) ? (opt.text || opt.textContent) : ""),
          });
        }
      }

      fields.push({
        tag: tag,
        type: type,
        selector: selectorFor(el),
        name: attr(el, "name"),
        id: attr(el, "id"),
        placeholder: clip(el.placeholder || ""),
        label: labelFor(el),
        required: !!el.required || attr(el, "aria-required") === "true",
        visible: isVisible(el),
        autocomplete: attr(el, "autocomplete"),
        options: options,
      });
    }

    var rawActions = [];
    try {
      rawActions = Array.prototype.slice.call(
        document.querySelectorAll("button, a, input[type='submit'], input[type='button']")
      );
    } catch (e) {}

    var actions = [];
    for (var a = 0; a < rawActions.length && actions.length < MAX_ACTIONS; a++) {
      var node = rawActions[a];
      var nodeTag = String(node.tagName || "").toLowerCase();
      actions.push({
        tag: nodeTag,
        selector: selectorFor(node),
        text: clip(node.innerText || node.textContent || node.value || ""),
        href: nodeTag === "a" ? clip(node.href || "") : "",
        visible: isVisible(node),
      });
    }

    var signature = [
      String((window.location && window.location.host) || ""),
      String((window.location && window.location.pathname) || ""),
      String(fields.length),
      String(actions.length),
      fields.slice(0, 8).map(function(item) { return item.selector || ""; }).join("|"),
    ].join("::");

    var payload = {
      captured_at: new Date().toISOString(),
      url: String(window.location && window.location.href ? window.location.href : ""),
      title: clip(document.title || ""),
      host: String(window.location && window.location.host ? window.location.host : ""),
      path: String(window.location && window.location.pathname ? window.location.pathname : ""),
      summary: {
        forms: document.forms ? document.forms.length : 0,
        fields: fields.length,
        actions: actions.length,
      },
      field_candidates: fields,
      action_candidates: actions,
    };

    if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === "function") {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: "CLAIMLY_ADAPTER_SNAPSHOT",
        signature: signature,
        payload: payload,
      }));
    }
  } catch (e) {}
  return true;
})();
`;
}
