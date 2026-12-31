import { redirect } from "react-router";
import { assertSameOrigin, getSupabase } from "~/lib/auth.server";
import type { Route } from "./+types/logout";

export function loader() {
  throw redirect("/");
}

export async function action({ request, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  await getSupabase(context).auth.signOut({ scope: "local" });
  throw redirect("/");
}
