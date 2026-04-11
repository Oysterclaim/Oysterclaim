type Env = {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
};

function normalizePath(pathname: string): string {
  const clean = String(pathname || "").trim();
  if (!clean) return "/";
  if (clean === "/") return "/";
  return clean.replace(/\/+$/, "");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = normalizePath(url.pathname);

    const isMetricsPath = path === "/ops-metrics-2f8c9d4a" || path === "/ops-metrics-2f8c9d4a.html";
    if (isMetricsPath) {
      const assetUrl = new URL("/ops-metrics-2f8c9d4a.html", url.origin);
      const assetRequest = new Request(assetUrl.toString(), request);
      const response = await env.ASSETS.fetch(assetRequest);
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      headers.set("X-Claimly-Route", "ops-metrics");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    const isStatusPath = path === "/ops-metrics-status-2f8c9d4a" || path === "/ops-metrics-status-2f8c9d4a.html";
    if (isStatusPath) {
      const assetUrl = new URL("/ops-metrics-status-2f8c9d4a.html", url.origin);
      const assetRequest = new Request(assetUrl.toString(), request);
      const response = await env.ASSETS.fetch(assetRequest);
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "no-store");
      headers.set("X-Claimly-Route", "ops-metrics-status");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return new Response("Not found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  },
};
