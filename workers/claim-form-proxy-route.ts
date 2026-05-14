type Env = {};

declare const HTMLRewriter: {
  new (): {
    on: (selector: string, handlers: { element?: (element: Element) => void; text?: (text: Text) => void }) => any;
    transform: (response: Response) => Response;
  };
};

const PROXY_PATH = "/claim-proxy";
const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  "host",
  "cookie",
  "content-length",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "sec-fetch-dest",
  "sec-fetch-mode",
  "sec-fetch-site",
  "sec-fetch-user",
  "origin",
  "referer",
]);

function base64UrlEncode(value: string): string {
  const encoded = btoa(value);
  return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function prefixForHost(host: string): string {
  return `cp_${base64UrlEncode(host)}_`;
}

function cookieNameKey(host: string, name: string): string {
  return `${prefixForHost(host)}${base64UrlEncode(name)}`;
}

function trim(value: string | null | undefined): string {
  return String(value || "").trim();
}

function getTargetUrl(requestUrl: URL): URL | null {
  const raw = trim(requestUrl.searchParams.get("url"));
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function shouldRewriteHtml(contentType: string): boolean {
  return /\btext\/html\b/i.test(contentType);
}

function shouldRewriteSrcset(contentType: string): boolean {
  return /\btext\/html\b/i.test(contentType);
}

function toProxyUrl(origin: string, absoluteTargetUrl: string): string {
  return `${origin}${PROXY_PATH}?url=${encodeURIComponent(absoluteTargetUrl)}`;
}

function unwrapIfAlreadyProxied(rawUrl: string, proxyOrigin: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (`${parsed.protocol}//${parsed.host}` !== proxyOrigin) return rawUrl;
    if (parsed.pathname !== PROXY_PATH) return rawUrl;
    const nested = trim(parsed.searchParams.get("url"));
    return /^https?:\/\//i.test(nested) ? nested : rawUrl;
  } catch {
    return rawUrl;
  }
}

function resolveAgainst(baseUrl: string, rawUrl: string): string {
  return new URL(rawUrl, baseUrl).toString();
}

function rewriteUrlValue(rawUrl: string | null, baseUrl: string, proxyOrigin: string): string | null {
  const value = trim(rawUrl);
  if (!value) return rawUrl;
  if (value.startsWith("#")) return value;
  if (/^(javascript|mailto|tel|sms|data):/i.test(value)) return value;
  try {
    const resolved = resolveAgainst(baseUrl, value);
    return toProxyUrl(proxyOrigin, unwrapIfAlreadyProxied(resolved, proxyOrigin));
  } catch {
    return value;
  }
}

function rewriteSrcsetValue(rawValue: string | null, baseUrl: string, proxyOrigin: string): string | null {
  const value = trim(rawValue);
  if (!value) return rawValue;
  return value
    .split(",")
    .map((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed) return trimmed;
      const parts = trimmed.split(/\s+/);
      const rewritten = rewriteUrlValue(parts[0], baseUrl, proxyOrigin) ?? parts[0];
      return [rewritten, ...parts.slice(1)].join(" ").trim();
    })
    .join(", ");
}

function getProxyOrigin(requestUrl: URL): string {
  return `${requestUrl.protocol}//${requestUrl.host}`;
}

function parseCookieHeader(header: string | null): Array<{ name: string; value: string }> {
  if (!header) return [];
  return header
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf("=");
      if (index < 0) return null;
      return {
        name: part.slice(0, index).trim(),
        value: part.slice(index + 1).trim(),
      };
    })
    .filter((entry): entry is { name: string; value: string } => Boolean(entry));
}

function buildUpstreamCookieHeader(request: Request, target: URL): string {
  const prefix = prefixForHost(target.host);
  const cookies = parseCookieHeader(request.headers.get("Cookie"));
  const forwarded: string[] = [];

  for (const cookie of cookies) {
    if (!cookie.name.startsWith(prefix)) continue;
    const encodedOriginalName = cookie.name.slice(prefix.length);
    try {
      const originalName = atob(encodedOriginalName.replace(/-/g, "+").replace(/_/g, "/"));
      if (!originalName) continue;
      forwarded.push(`${originalName}=${cookie.value}`);
    } catch {
      continue;
    }
  }

  return forwarded.join("; ");
}

function resolveUpstreamReferer(request: Request): string {
  const referer = trim(request.headers.get("Referer"));
  if (!referer) return "";
  try {
    const refererUrl = new URL(referer);
    const upstream = getTargetUrl(refererUrl);
    return upstream?.toString() ?? "";
  } catch {
    return "";
  }
}

function buildUpstreamHeaders(request: Request, target: URL): Headers {
  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const normalizedKey = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(normalizedKey)) return;
    headers.set(key, value);
  });

  const cookieHeader = buildUpstreamCookieHeader(request, target);
  if (cookieHeader) headers.set("Cookie", cookieHeader);

  const referer = resolveUpstreamReferer(request);
  if (referer) headers.set("Referer", referer);
  if (request.method !== "GET" && request.method !== "HEAD") {
    headers.set("Origin", target.origin);
  }

  return headers;
}

function getSetCookieValues(headers: Headers): string[] {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === "function") {
    return anyHeaders.getSetCookie();
  }

  const single = headers.get("Set-Cookie");
  return single ? [single] : [];
}

function rewriteSetCookieValue(rawCookie: string, target: URL): string | null {
  const raw = trim(rawCookie);
  if (!raw) return null;

  const parts = raw.split(";").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const first = parts[0];
  const equalsIndex = first.indexOf("=");
  if (equalsIndex <= 0) return null;

  const originalName = first.slice(0, equalsIndex).trim();
  const originalValue = first.slice(equalsIndex + 1);
  if (!originalName) return null;

  const attrs = parts.slice(1).filter((part) => {
    const lower = part.toLowerCase();
    return !lower.startsWith("domain=") && !lower.startsWith("path=") && !lower.startsWith("samesite=");
  });

  const rewrittenName = cookieNameKey(target.host, originalName);
  const next = [`${rewrittenName}=${originalValue}`, `Path=${PROXY_PATH}`, "SameSite=Lax"];
  if (target.protocol === "https:") next.push("Secure");
  next.push(...attrs);
  return next.join("; ");
}

function sanitizeResponseHeaders(upstream: Response, target: URL): Headers {
  const headers = new Headers(upstream.headers);
  headers.delete("Content-Security-Policy");
  headers.delete("Content-Security-Policy-Report-Only");
  headers.delete("X-Frame-Options");
  headers.delete("Frame-Options");
  headers.delete("Content-Length");
  headers.delete("Set-Cookie");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Claimly-Proxy", "claim-form");
  headers.set("X-Claimly-Upstream-Url", upstream.url || target.toString());

  for (const setCookieValue of getSetCookieValues(upstream.headers)) {
    const rewritten = rewriteSetCookieValue(setCookieValue, target);
    if (!rewritten) continue;
    headers.append("Set-Cookie", rewritten);
  }

  return headers;
}

function buildBootstrapScript(upstreamUrl: string, proxyOrigin: string): string {
  const safeUpstreamUrl = JSON.stringify(upstreamUrl);
  const safeProxyBase = JSON.stringify(`${proxyOrigin}${PROXY_PATH}`);

  return `
<script>
(function () {
  if (window.__CLAIMLY_PROXY_BOOTSTRAP__) return;
  window.__CLAIMLY_PROXY_BOOTSTRAP__ = true;

  var currentUpstreamUrl = ${safeUpstreamUrl};
  var proxyBase = ${safeProxyBase};

  function toProxyUrl(raw, base) {
    var value = String(raw || "").trim();
    if (!value || value === "#" || value.indexOf("javascript:") === 0) return value;
    if (/^(mailto|tel|sms|data):/i.test(value)) return value;
    try {
      var resolvedUrl = new URL(value, base || currentUpstreamUrl);
      if ((resolvedUrl.protocol + "//" + resolvedUrl.host) === window.location.origin && resolvedUrl.pathname === "${PROXY_PATH}") {
        var nested = String(resolvedUrl.searchParams.get("url") || "").trim();
        if (new RegExp("^https?://", "i").test(nested)) {
          resolvedUrl = new URL(nested);
        }
      }
      var resolved = resolvedUrl.toString();
      return proxyBase + "?url=" + encodeURIComponent(resolved);
    } catch (_) {
      return value;
    }
  }

  function rewriteRequestInput(input) {
    if (typeof input === "string") return toProxyUrl(input, currentUpstreamUrl);
    if (input instanceof URL) return toProxyUrl(input.toString(), currentUpstreamUrl);
    if (typeof Request !== "undefined" && input instanceof Request) {
      return new Request(toProxyUrl(input.url, currentUpstreamUrl), input);
    }
    return input;
  }

  var originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (input, init) {
      return originalFetch.call(window, rewriteRequestInput(input), init);
    };
  }

  var OriginalXHR = window.XMLHttpRequest;
  if (OriginalXHR && OriginalXHR.prototype && typeof OriginalXHR.prototype.open === "function") {
    var originalOpen = OriginalXHR.prototype.open;
    OriginalXHR.prototype.open = function (method, url, async, user, password) {
      return originalOpen.call(this, method, toProxyUrl(url, currentUpstreamUrl), async, user, password);
    };
  }

  function rewriteAnchor(anchor) {
    if (!anchor || !anchor.getAttribute) return;
    var href = anchor.getAttribute("href");
    if (!href) return;
    anchor.setAttribute("href", toProxyUrl(href, currentUpstreamUrl));
  }

  function rewriteForm(form) {
    if (!form) return;
    var action = form.getAttribute("action") || currentUpstreamUrl;
    form.setAttribute("action", toProxyUrl(action, currentUpstreamUrl));
    try { form.setAttribute("target", "_self"); } catch (_) {}
  }

  document.addEventListener("click", function (event) {
    var node = event && event.target;
    while (node && node !== document) {
      if (node.tagName === "A") {
        rewriteAnchor(node);
        break;
      }
      node = node.parentElement;
    }
  }, true);

  document.addEventListener("submit", function (event) {
    var form = event && event.target;
    if (!form || form.tagName !== "FORM") return;
    rewriteForm(form);
  }, true);

  var originalOpenWindow = window.open;
  if (typeof originalOpenWindow === "function") {
    window.open = function (url, target, features) {
      return originalOpenWindow.call(window, toProxyUrl(url, currentUpstreamUrl), target, features);
    };
  }
})();
</script>`;
}

class AttributeRewriteHandler {
  constructor(
    private readonly attrName: string,
    private readonly upstreamUrl: string,
    private readonly proxyOrigin: string,
    private readonly srcset: boolean = false,
  ) {}

  element(element: Element): void {
    const current = element.getAttribute(this.attrName);
    if (!current) return;
    const rewritten = this.srcset
      ? rewriteSrcsetValue(current, this.upstreamUrl, this.proxyOrigin)
      : rewriteUrlValue(current, this.upstreamUrl, this.proxyOrigin);
    if (rewritten) {
      element.setAttribute(this.attrName, rewritten);
    }
  }
}

class RemoveElementHandler {
  element(element: Element): void {
    element.remove();
  }
}

class HeadInjectionHandler {
  constructor(
    private readonly upstreamUrl: string,
    private readonly proxyOrigin: string,
  ) {}

  element(element: Element): void {
    element.append(buildBootstrapScript(this.upstreamUrl, this.proxyOrigin), { html: true });
  }
}

function buildHtmlResponse(upstream: Response, target: URL, requestUrl: URL): Response {
  const proxyOrigin = getProxyOrigin(requestUrl);
  const finalUpstreamUrl = upstream.url || target.toString();
  const headers = sanitizeResponseHeaders(upstream, target);

  const baseResponse = new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });

  const rewriter = new HTMLRewriter()
    .on("head", new HeadInjectionHandler(finalUpstreamUrl, proxyOrigin))
    .on("base", new RemoveElementHandler())
    .on("meta[http-equiv='Content-Security-Policy']", new RemoveElementHandler())
    .on("meta[http-equiv='refresh']", new RemoveElementHandler())
    .on("script[src*='static.cloudflareinsights.com']", new RemoveElementHandler())
    .on("script[src*='connect.facebook.net']", new RemoveElementHandler())
    .on("script[src*='redditstatic.com/ads/pixel.js']", new RemoveElementHandler())
    .on("script[src*='analytics.tiktok.com']", new RemoveElementHandler())
    .on("a[href]", new AttributeRewriteHandler("href", finalUpstreamUrl, proxyOrigin))
    .on("link[href]", new AttributeRewriteHandler("href", finalUpstreamUrl, proxyOrigin))
    .on("script[src]", new AttributeRewriteHandler("src", finalUpstreamUrl, proxyOrigin))
    .on("img[src]", new AttributeRewriteHandler("src", finalUpstreamUrl, proxyOrigin))
    .on("img[srcset]", new AttributeRewriteHandler("srcset", finalUpstreamUrl, proxyOrigin, true))
    .on("source[src]", new AttributeRewriteHandler("src", finalUpstreamUrl, proxyOrigin))
    .on("source[srcset]", new AttributeRewriteHandler("srcset", finalUpstreamUrl, proxyOrigin, true))
    .on("form[action]", new AttributeRewriteHandler("action", finalUpstreamUrl, proxyOrigin))
    .on("iframe[src]", new AttributeRewriteHandler("src", finalUpstreamUrl, proxyOrigin))
    .on("[xlink\\:href]", new AttributeRewriteHandler("xlink:href", finalUpstreamUrl, proxyOrigin))
    .on("[href]", new AttributeRewriteHandler("href", finalUpstreamUrl, proxyOrigin));

  return rewriter.transform(baseResponse);
}

function buildPassThroughResponse(upstream: Response, target: URL): Response {
  const headers = sanitizeResponseHeaders(upstream, target);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    const requestUrl = new URL(request.url);
    if (requestUrl.pathname !== PROXY_PATH) {
      return new Response("Not found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    const target = getTargetUrl(requestUrl);
    if (!target) {
      return new Response("Missing or invalid url parameter.", {
        status: 400,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }

    const upstreamRequest = new Request(target.toString(), {
      method: request.method,
      headers: buildUpstreamHeaders(request, target),
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "follow",
    });

    const upstream = await fetch(upstreamRequest);
    const contentType = trim(upstream.headers.get("Content-Type"));

    if (shouldRewriteHtml(contentType)) {
      return buildHtmlResponse(upstream, target, requestUrl);
    }

    return buildPassThroughResponse(upstream, target);
  },
};
