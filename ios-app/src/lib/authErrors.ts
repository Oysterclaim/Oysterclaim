export type AuthMode = "signin" | "signup";

type ErrorParts = {
  message: string;
  lowerMessage: string;
  lowerCode: string;
};

function parseError(err: unknown): ErrorParts {
  const record = err && typeof err === "object" ? (err as Record<string, unknown>) : null;

  const fromError = err instanceof Error ? err.message : "";
  const fromMessage = typeof record?.message === "string" ? record.message : "";
  const fromDescription = typeof record?.error_description === "string" ? record.error_description : "";
  const fallback = String(err ?? "");

  const message = (fromError || fromMessage || fromDescription || fallback).trim();

  const codeRaw =
    (typeof record?.code === "string" ? record.code : "") ||
    (typeof record?.error_code === "string" ? record.error_code : "") ||
    (typeof record?.error === "string" ? record.error : "");

  return {
    message,
    lowerMessage: message.toLowerCase(),
    lowerCode: codeRaw.trim().toLowerCase(),
  };
}

function isDuplicateSignupError(parts: ErrorParts): boolean {
  if (
    parts.lowerCode === "user_already_exists" ||
    parts.lowerCode === "identity_already_exists" ||
    parts.lowerCode === "email_exists" ||
    parts.lowerCode === "email_address_exists"
  ) {
    return true;
  }

  const message = parts.lowerMessage;
  if (!message) return false;

  return (
    /\buser already registered\b/.test(message) ||
    /\balready been registered\b/.test(message) ||
    /\bemail already exists\b/.test(message) ||
    /\bemail already in use\b/.test(message) ||
    /\baccount already exists\b/.test(message)
  );
}

export function getAuthErrorMessage(err: unknown, mode: AuthMode, networkHint: string): string {
  const parts = parseError(err);
  const lower = parts.lowerMessage;

  if (
    lower.includes("network request failed") ||
    lower.includes("failed to fetch") ||
    lower.includes("network error")
  ) {
    return "Can't reach the server. " + networkHint;
  }

  if (
    lower.includes("signup requires a valid password") ||
    lower.includes("password should be at least")
  ) {
    return "Password must be at least 6 characters.";
  }

  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many attempts. Try again in a few minutes.";
  }

  if (mode === "signup" && isDuplicateSignupError(parts)) {
    return "An account with this email already exists. Sign in instead.";
  }

  if (lower.includes("email not confirmed")) {
    return "Check your email and open the confirmation link, then sign in.";
  }

  if (
    lower.includes("invalid login credentials") ||
    lower.includes("invalid_credentials")
  ) {
    return "Wrong email or password. Try again.";
  }

  if (parts.message) {
    return (mode === "signup" ? "Sign up failed: " : "Sign in failed: ") + parts.message;
  }

  return mode === "signup" ? "Sign up failed. Try again." : "Sign in failed. Try again.";
}

