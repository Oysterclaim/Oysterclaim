#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ADAPTER_DIR = path.join(ROOT, "src", "data", "adapters");

const PROFILE_KEY_ALIASES = new Map([
  ["identity.firstname", "identity.first_name"],
  ["identity.first_name", "identity.first_name"],
  ["identity.lastname", "identity.last_name"],
  ["identity.last_name", "identity.last_name"],
  ["contact.email", "contact.email"],
  ["contact.phone", "contact.phone"],
  ["contact.phone_number", "contact.phone"],
  ["address.street", "address.street1"],
  ["address.street1", "address.street1"],
  ["address.city", "address.city"],
  ["address.state", "address.region"],
  ["address.region", "address.region"],
  ["address.zip", "address.postal_code"],
  ["address.postalcode", "address.postal_code"],
  ["address.postal_code", "address.postal_code"],
  ["address.country", "address.country"],
]);

const PROFILE_ORDER = new Map([
  ["identity.first_name", 10],
  ["identity.last_name", 20],
  ["contact.email", 30],
  ["contact.phone", 40],
  ["address.street1", 50],
  ["address.city", 60],
  ["address.region", 70],
  ["address.postal_code", 80],
  ["address.country", 90],
]);

const BASE_REQUIRED_PROFILE_FIELDS = new Set([
  "identity.first_name",
  "identity.last_name",
  "contact.email",
  "contact.phone",
]);

const SECRET_ALIAS_MAP = {
  claim_number: "claim_id",
  class_member_id: "claim_id",
  unique_id: "claim_id",
  notice_id: "claim_id",
  passcode: "pin",
  password: "pin",
  netuser: "claim_id",
  netpass: "pin",
};

function normalizeForAlias(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
}

function normalizeProfileKey(raw) {
  const key = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, "");
  return PROFILE_KEY_ALIASES.get(key) || "";
}

function canonicalizeSecretType(raw) {
  const normalized = normalizeForAlias(raw);
  if (!normalized) return "";
  return SECRET_ALIAS_MAP[normalized] || normalized;
}

function stripBom(text) {
  return String(text || "").replace(/^\uFEFF/, "");
}

function extractTargets(action) {
  const targets = [];
  if (!action || typeof action !== "object") return targets;

  if (Array.isArray(action.targets)) {
    for (const target of action.targets) {
      if (!target || typeof target !== "object") continue;
      const next = {};
      if (typeof target.byName === "string" && target.byName.trim()) next.byName = target.byName.trim();
      if (typeof target.byId === "string" && target.byId.trim()) next.byId = target.byId.trim();
      if (typeof target.bySelector === "string" && target.bySelector.trim()) next.bySelector = target.bySelector.trim();
      if (next.byName || next.byId || next.bySelector) targets.push(next);
    }
  }

  if (action.target && typeof action.target === "object") {
    const next = {};
    if (typeof action.target.byName === "string" && action.target.byName.trim()) next.byName = action.target.byName.trim();
    if (typeof action.target.byId === "string" && action.target.byId.trim()) next.byId = action.target.byId.trim();
    if (typeof action.target.bySelector === "string" && action.target.bySelector.trim()) next.bySelector = action.target.bySelector.trim();
    if (next.byName || next.byId || next.bySelector) targets.push(next);
  }

  const seen = new Set();
  const deduped = [];
  for (const target of targets) {
    const sig = JSON.stringify(target);
    if (seen.has(sig)) continue;
    seen.add(sig);
    deduped.push(target);
  }
  return deduped;
}

function upsertInventoryEntry(map, source, key, targets, required) {
  if (!source || !key) return;
  const sig = `${source}:${key}`;
  const existing = map.get(sig);
  if (!existing) {
    map.set(sig, {
      key,
      source,
      required: required === true,
      targets: Array.isArray(targets) ? [...targets] : [],
    });
    return;
  }

  if (required === true) {
    existing.required = true;
  }

  const combined = Array.isArray(existing.targets) ? [...existing.targets] : [];
  if (Array.isArray(targets)) {
    for (const target of targets) combined.push(target);
  }

  const seen = new Set();
  const deduped = [];
  for (const target of combined) {
    const sigTarget = JSON.stringify(target);
    if (seen.has(sigTarget)) continue;
    seen.add(sigTarget);
    deduped.push(target);
  }
  existing.targets = deduped;
}

function collectFieldInventory(adapter) {
  const bySignature = new Map();

  const steps = Array.isArray(adapter.steps) ? adapter.steps : [];
  for (const step of steps) {
    const actions = Array.isArray(step.prefill_actions) ? step.prefill_actions : [];
    for (const action of actions) {
      const value = action && typeof action === "object" ? action.value : null;
      const source = value && typeof value.source === "string" ? value.source.trim() : "";
      if (source !== "profile" && source !== "secret" && source !== "constant") continue;

      const rawKey =
        source === "constant"
          ? String((value && value.key) || (value && value.value) || "").trim()
          : String((value && value.key) || (value && value.type) || "").trim();
      if (!rawKey) continue;

      let key = "";
      if (source === "profile") {
        key = normalizeProfileKey(rawKey);
      } else if (source === "secret") {
        key = canonicalizeSecretType(rawKey);
      } else {
        key = rawKey;
      }
      if (!key) continue;

      const required = source === "profile" && BASE_REQUIRED_PROFILE_FIELDS.has(key);
      const targets = extractTargets(action);
      upsertInventoryEntry(bySignature, source, key, targets, required);
    }
  }

  const requiredSecrets = Array.isArray(adapter.requirements && adapter.requirements.required_secrets)
    ? adapter.requirements.required_secrets
    : [];
  for (const secret of requiredSecrets) {
    const key = canonicalizeSecretType(secret);
    if (!key) continue;
    upsertInventoryEntry(bySignature, "secret", key, [], true);
  }

  const fields = Array.from(bySignature.values()).map((entry) => {
    const out = {
      key: entry.key,
      source: entry.source,
    };
    if (entry.required === true) out.required = true;
    if (Array.isArray(entry.targets) && entry.targets.length > 0) out.targets = entry.targets;
    return out;
  });

  fields.sort((a, b) => {
    const sourceRank = { profile: 1, secret: 2, constant: 3 };
    const aSource = sourceRank[a.source] || 9;
    const bSource = sourceRank[b.source] || 9;
    if (aSource !== bSource) return aSource - bSource;

    if (a.source === "profile" && b.source === "profile") {
      const aOrder = PROFILE_ORDER.get(a.key) || 999;
      const bOrder = PROFILE_ORDER.get(b.key) || 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
    }

    if (a.required === true && b.required !== true) return -1;
    if (b.required === true && a.required !== true) return 1;

    return String(a.key).localeCompare(String(b.key));
  });

  return fields;
}

function main() {
  const files = fs
    .readdirSync(ADAPTER_DIR)
    .filter((name) => name.startsWith("claim-") && name.endsWith(".json"))
    .sort((a, b) => a.localeCompare(b));

  const timestamp = new Date().toISOString();
  let updated = 0;
  let skipped = 0;

  for (const name of files) {
    const fullPath = path.join(ADAPTER_DIR, name);
    const raw = stripBom(fs.readFileSync(fullPath, "utf8"));
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(`Failed to parse ${name}: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!parsed || typeof parsed !== "object" || parsed.mode !== "guided_webview") {
      skipped += 1;
      continue;
    }

    const fields = collectFieldInventory(parsed);
    parsed.field_inventory = {
      updated_at: timestamp,
      fields,
    };

    const nextRaw = `${JSON.stringify(parsed, null, 2)}\n`;
    if (nextRaw !== raw) {
      fs.writeFileSync(fullPath, nextRaw, "utf8");
      updated += 1;
    }
  }

  console.log(`Field inventory sync complete. Updated ${updated} guided adapters. Skipped ${skipped} non-guided adapters.`);
}

main();
