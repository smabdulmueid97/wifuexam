import { createRequestHandler } from "react-router";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request) {
    const response = await requestHandler(request);
    const res = new Response(response.body, response);
    res.headers.set("X-Content-Type-Options", "nosniff");
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    return res;
  },

  // A free Supabase project pauses after a week without activity; one call a day prevents that.
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      fetch(`${env.SUPABASE_URL}/rest/v1/rpc/ping`, {
        method: "POST",
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: "{}",
      }).then((res) => {
        if (!res.ok) console.error(`Supabase keep-alive failed: ${res.status}`);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
