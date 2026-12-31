import { NextResponse } from "next/server";
import { getSupabase, safeNext } from "@/lib/supabase";

/** Google sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await (await getSupabase()).auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(safeNext(url.searchParams.get("next")), url.origin));
    }
    console.error("Google sign-in failed", error.message);
  }
  return NextResponse.redirect(new URL("/login?error=google", url.origin));
}
