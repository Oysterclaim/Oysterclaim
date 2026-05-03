const MAX_BUFFER_ENTRIES = 80;
const MAX_ENTRY_LENGTH = 240;
const RECENT_DIAGNOSTICS: string[] = [];

const REDACTED_EMAIL = "[redacted-email]";
const REDACTED_TOKEN = "[redacted-token]";

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const TOKEN_PATTERN =
  /\b(?:eyJ[A-Za-z0-9._-]{16,}|ya29\.[A-Za-z0-9._-]+|sbp_[A-Za-z0-9]+|(?:pk|sk)_(?:live|test)_[A-Za-z0-9]+|[A-F0-9]{24,}|[A-Za-z0-9_-]{32,})\b/g;
const SENSITIVE_KEY_PATTERN = /(token|secret|password|passcode|pin|ssn|email|authorization|cookie|session|refresh)/i;

type JsonLike = string | number | boolean | null | JsonLike[] | { [key: string]: JsonLike };

function truncate(value: string): string {
  if (value.length <= MAX_ENTRY_LENGTH) return value;
  return `${value.slice(0, MAX_ENTRY_LENGTH)}...`;
}

function redactString(value: string): string {
  return truncate(value.replace(EMAIL_PATTERN, REDACTED_EMAIL).replace(TOKEN_PATTERN, REDACTED_TOKEN));
}

function sanitizeValue(value: unknown, depth = 0): JsonLike {
  if (value == null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return redactString(value);
  if (value instanceof Error) {
    return {
      name: redactString(value.name || "Error"),
      message: redactString(value.message || ""),
    };
  }
  if (depth >= 2) return null;
  if (Array.isArray(value)) {
    return value.slice(0, 8).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, JsonLike> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>).slice(0, 12)) {
      if (!key) continue;
      out[key] = SENSITIVE_KEY_PATTERN.test(key) ? REDACTED_TOKEN : sanitizeValue(child, depth + 1);
    }
    return out;
  }
  return redactString(String(value));
}

function pushDiagnostic(level: "warn" | "error", message: string, details: unknown[]): void {
  if (!__DEV__) return;

  const normalized = details
    .map((item) => sanitizeValue(item))
    .filter((item) => item != null)
    .map((item) => (typeof item === "string" ? item : JSON.stringify(item)));
  const entry = [level.toUpperCase(), redactString(message), ...normalized].join(" | ");

  RECENT_DIAGNOSTICS.push(entry);
  while (RECENT_DIAGNOSTICS.length > MAX_BUFFER_ENTRIES) {
    RECENT_DIAGNOSTICS.shift();
  }
}

export function logWarn(message: string, ...details: unknown[]): void {
  pushDiagnostic("warn", message, details);
}

export function logError(message: string, ...details: unknown[]): void {
  pushDiagnostic("error", message, details);
}

export function getRecentDiagnostics(): string[] {
  return [...RECENT_DIAGNOSTICS];
}
