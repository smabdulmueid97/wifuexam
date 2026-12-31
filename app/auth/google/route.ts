import { NextResponse } from "next/server";
import { getSupabase, safeNext } from "@/lib/supabase";

/** Starts Google sign-in. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const { data, error } = await (
    await getSupabase()
  ).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${url.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
    },
  });
  return NextResponse.redirect(error || !data.url ? `${url.origin}/login?error=google` : data.url);
}
