import { redirect } from "react-router";
import { getSupabase, safeNext } from "~/lib/auth.server";
import type { Route } from "./+types/callback";

/** Google sends people back here with a one-time code. */
export async function loader({ request, context }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (!code) throw redirect("/login?error=1");
  const { error } = await getSupabase(context).auth.exchangeCodeForSession(code);
  if (error) {
    console.error("Google sign-in failed", error.message);
    throw redirect("/login?error=1");
  }
  throw redirect(safeNext(params.get("next")));
}
