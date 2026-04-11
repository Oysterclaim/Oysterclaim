import type { Adapter, FieldInventoryEntry, Step, PrefillAction, PrefillTarget } from "./types";

export class AdapterValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterValidationError";
  }
}

export function validateAdapter(data: unknown): asserts data is Adapter {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new AdapterValidationError("Adapter must be an object");
  }

  const adapter = data as Partial<Adapter>;

  // Required top-level fields
  if (!adapter.claim_id || typeof adapter.claim_id !== "string") {
    throw new AdapterValidationError("Adapter must have a string 'claim_id'");
  }

  if (adapter.mode !== "guided_webview" && adapter.mode !== "track_only") {
    throw new AdapterValidationError("Adapter 'mode' must be 'guided_webview' or 'track_only'");
  }

  if (!adapter.version || typeof adapter.version !== "string") {
    throw new AdapterValidationError("Adapter must have a string 'version'");
  }

  if (!adapter.status || !["draft", "qa", "live"].includes(adapter.status)) {
    throw new AdapterValidationError("Adapter 'status' must be 'draft', 'qa', or 'live'");
  }

  // URLs
  if (!adapter.urls || typeof adapter.urls !== "object") {
    throw new AdapterValidationError("Adapter must have a 'urls' object");
  }

  if (!adapter.urls.start_url || typeof adapter.urls.start_url !== "string") {
    throw new AdapterValidationError("Adapter 'urls.start_url' is required");
  }

  if (!adapter.urls.landing_url || typeof adapter.urls.landing_url !== "string") {
    throw new AdapterValidationError("Adapter 'urls.landing_url' is required");
  }

  // Allowlist
  if (!adapter.allowlist || typeof adapter.allowlist !== "object") {
    throw new AdapterValidationError("Adapter must have an 'allowlist' object");
  }

  if (!Array.isArray(adapter.allowlist.allowed_hosts) || adapter.allowlist.allowed_hosts.length === 0) {
    throw new AdapterValidationError("Adapter 'allowlist.allowed_hosts' must be a non-empty array");
  }

  // Requirements
  if (!adapter.requirements || typeof adapter.requirements !== "object") {
    throw new AdapterValidationError("Adapter must have a 'requirements' object");
  }

  if (!Array.isArray(adapter.requirements.required_secrets)) {
    throw new AdapterValidationError("Adapter 'requirements.required_secrets' must be an array");
  }

  if (!Array.isArray(adapter.requirements.recommended_docs)) {
    throw new AdapterValidationError("Adapter 'requirements.recommended_docs' must be an array");
  }

  if (adapter.field_inventory != null) {
    if (typeof adapter.field_inventory !== "object" || Array.isArray(adapter.field_inventory)) {
      throw new AdapterValidationError("Adapter 'field_inventory' must be an object when present");
    }
    if (!Array.isArray(adapter.field_inventory.fields)) {
      throw new AdapterValidationError("Adapter 'field_inventory.fields' must be an array when present");
    }
    for (const entry of adapter.field_inventory.fields) {
      validateFieldInventoryEntry(entry);
    }
  }

  // Steps
  if (!Array.isArray(adapter.steps) || adapter.steps.length === 0) {
    throw new AdapterValidationError("Adapter must have at least one step");
  }

  for (const step of adapter.steps) {
    validateStep(step);
  }

  // Completion
  if (!adapter.completion || typeof adapter.completion !== "object") {
    throw new AdapterValidationError("Adapter must have a 'completion' object");
  }

  if (adapter.completion.type !== "user_confirmed_submit") {
    throw new AdapterValidationError("Adapter 'completion.type' must be 'user_confirmed_submit'");
  }
}

function validateStep(step: unknown): asserts step is Step {
  if (!step || typeof step !== "object" || Array.isArray(step)) {
    throw new AdapterValidationError("Step must be an object");
  }

  const s = step as Partial<Step>;

  if (!s.id || typeof s.id !== "string") {
    throw new AdapterValidationError("Step must have a string 'id'");
  }

  if (!s.label || typeof s.label !== "string") {
    throw new AdapterValidationError("Step must have a string 'label'");
  }

  if (!s.match || typeof s.match !== "object" || Array.isArray(s.match)) {
    throw new AdapterValidationError("Step must have a 'match' object");
  }

  const match = s.match as Partial<Step["match"]>;
  const hasMatch =
    (Array.isArray(match.url_contains) && match.url_contains.length > 0) ||
    (typeof match.url_regex === "string") ||
    (Array.isArray(match.selector_exists) && match.selector_exists.length > 0);

  if (!hasMatch) {
    throw new AdapterValidationError("Step 'match' must have at least one of: url_contains, url_regex, or selector_exists");
  }

  if (!Array.isArray(s.instructions) || s.instructions.length === 0) {
    throw new AdapterValidationError("Step must have at least one instruction");
  }

  if (s.prefill_actions) {
    if (!Array.isArray(s.prefill_actions)) {
      throw new AdapterValidationError("Step 'prefill_actions' must be an array");
    }

    for (const action of s.prefill_actions) {
      validatePrefillAction(action);
    }
  }
}

function validatePrefillAction(action: unknown): asserts action is PrefillAction {
  if (!action || typeof action !== "object" || Array.isArray(action)) {
    throw new AdapterValidationError("PrefillAction must be an object");
  }

  const a = action as Partial<PrefillAction>;

  const hasTarget = a.target && typeof a.target === "object" && !Array.isArray(a.target) &&
    !!(a.target.byName || a.target.byId || a.target.bySelector);
  const hasTargets = Array.isArray(a.targets) && a.targets.length > 0 &&
    a.targets.every((t: unknown) => t && typeof t === "object" && !Array.isArray(t) &&
      !!((t as PrefillTarget).byName || (t as PrefillTarget).byId || (t as PrefillTarget).bySelector));
  if (!hasTarget && !hasTargets) {
    throw new AdapterValidationError("PrefillAction must have 'target' or non-empty 'targets' with byName, byId, or bySelector");
  }

  if (!a.value || typeof a.value !== "object" || Array.isArray(a.value)) {
    throw new AdapterValidationError("PrefillAction must have a 'value' object");
  }

  const value = a.value as Partial<PrefillAction["value"]>;
  if (value.source !== "profile" && value.source !== "secret" && value.source !== "constant") {
    throw new AdapterValidationError("PrefillAction 'value.source' must be 'profile', 'secret', or 'constant'");
  }

  if (value.source === "profile" || value.source === "secret") {
    if (!value.key && !value.type) {
      throw new AdapterValidationError("PrefillAction with source 'profile' or 'secret' must have a 'key' or 'type'");
    }
  }

  if (value.source === "constant") {
    if (typeof value.value !== "string") {
      throw new AdapterValidationError("PrefillAction with source 'constant' must have a string 'value'");
    }
  }
}

function validateFieldInventoryEntry(entry: unknown): asserts entry is FieldInventoryEntry {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new AdapterValidationError("Field inventory entry must be an object");
  }
  const item = entry as Partial<FieldInventoryEntry>;
  if (!item.key || typeof item.key !== "string") {
    throw new AdapterValidationError("Field inventory entry 'key' must be a string");
  }
  if (item.source !== "profile" && item.source !== "secret" && item.source !== "constant") {
    throw new AdapterValidationError("Field inventory entry 'source' must be 'profile', 'secret', or 'constant'");
  }
  if (item.targets != null) {
    if (!Array.isArray(item.targets)) {
      throw new AdapterValidationError("Field inventory entry 'targets' must be an array when present");
    }
    for (const target of item.targets) {
      if (!target || typeof target !== "object" || Array.isArray(target)) {
        throw new AdapterValidationError("Field inventory target must be an object");
      }
      if (!(target.byName || target.byId || target.bySelector)) {
        throw new AdapterValidationError("Field inventory target must include byName, byId, or bySelector");
      }
    }
  }
}
