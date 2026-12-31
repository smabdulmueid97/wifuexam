import handler from "vinext/server/fetch-handler";
import { SUPABASE_KEY, SUPABASE_URL } from "../lib/config";

export default {
  fetch: handler.fetch,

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
