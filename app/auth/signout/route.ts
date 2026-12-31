import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return new NextResponse(null, { status: 403 });
  }
  await (await getSupabase()).auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/", request.url), 303);
}
