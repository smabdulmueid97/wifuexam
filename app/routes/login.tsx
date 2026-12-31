import { env } from "cloudflare:workers";
import { data, redirect, useSearchParams } from "react-router";
import { GoogleButton } from "~/components/google-button";
import { assertSameOrigin, getSupabase, getUser, safeNext } from "~/lib/auth.server";
import type { Route } from "./+types/login";

export function loader({ request, context }: Route.LoaderArgs) {
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  if (getUser(context)) throw redirect(next);
  return { next };
}

/** Starts Google sign-in. */
export async function action({ request, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  const { success } = await env.AUTH_LIMITER.limit({
    key: request.headers.get("CF-Connecting-IP") ?? "unknown",
  });
  if (!success) throw data(null, { status: 429 });

  const next = safeNext((await request.formData()).get("next"));
  const { data: oauth, error } = await getSupabase(context).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${new URL(request.url).origin}/auth/callback?next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
    },
  });
  if (error || !oauth.url) throw redirect("/login?error=1");
  throw redirect(oauth.url);
}

export default function Login({ loaderData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  return (
    <div className="py-12 text-center">
      <h1 className="mb-6 text-2xl font-semibold">Sign in to take an exam</h1>
      {params.has("error") && (
        <p role="alert" className="mb-6 text-red-700">
          Google sign-in did not finish. Please try again.
        </p>
      )}
      <GoogleButton next={loaderData.next} />
    </div>
  );
}
