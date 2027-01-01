import handler from "vinext/server/fetch-handler";
import { SUPABASE_KEY, SUPABASE_URL } from "../lib/config";

type Handler = typeof handler.fetch;

/** Serves CSS and JS. A missing file must not be cached: it may exist seconds later. */
async function serveStatic(request: Request, assets: { fetch: typeof fetch }) {
  const found = await assets.fetch(request);
  const response = new Response(found.body, found);
  const ok = found.ok || found.status === 304;
  response.headers.set("Cache-Control", ok ? "public, max-age=31536000, immutable" : "no-store");
  return response;
}

export default {
  fetch(...args: Parameters<Handler>) {
    const [request, env] = args as unknown as [Request, { ASSETS: { fetch: typeof fetch } }];
    return new URL(request.url).pathname.startsWith("/_next/static/")
      ? serveStatic(request, env.ASSETS)
      : handler.fetch(...args);
  },

  // A free Supabase project pauses after a week without activity; one call a day prevents that.
  async scheduled() {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ping`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) console.error(`Supabase keep-alive failed: ${res.status}`);
  },
};
