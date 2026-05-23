const OYSTER_HOSTS = ["oysterclaim.com", "www.oysterclaim.com"];

const PAYMENT_HOST_SUFFIXES = [
  "stripe.com",
  "stripe.network",
  "paypal.com",
  "paypalobjects.com",
  "venmo.com",
  "zellepay.com",
  "cash.app",
  "digitaldisbursements.com",
  "epiqpay.com",
  "hyperwallet.com",
  "payoneer.com",
];

const CAPTCHA_HOSTS = [
  "challenges.cloudflare.com",
  "www.google.com",
  "www.gstatic.com",
  "www.recaptcha.net",
];

const EXTERNAL_SCHEME_PREFIXES = [
  "mailto:",
  "tel:",
  "sms:",
  "intent:",
  "paypal:",
  "venmo:",
  "cashapp:",
];

function hostMatchesSuffix(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`);
}

export function isSupportWebUrlAllowed(rawUrl: string): boolean {
  const value = String(rawUrl || "").trim();
  if (!value) return true;

  const lower = value.toLowerCase();
  if (EXTERNAL_SCHEME_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return false;
  }

  try {
    const parsed = new URL(value);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== "http:" && protocol !== "https:") return false;

    const host = parsed.hostname.toLowerCase();
    if (
      OYSTER_HOSTS.some(
        (allowed) => host === allowed || host.endsWith(`.${allowed.replace(/^\*\./, "")}`),
      )
    ) {
      return true;
    }
    if (CAPTCHA_HOSTS.includes(host)) return true;
    return PAYMENT_HOST_SUFFIXES.some((suffix) => hostMatchesSuffix(host, suffix));
  } catch {
    return false;
  }
}

export function isSupportWebExternalHandoff(rawUrl: string): boolean {
  const lower = String(rawUrl || "")
    .trim()
    .toLowerCase();
  return EXTERNAL_SCHEME_PREFIXES.some((prefix) => lower.startsWith(prefix));
}
