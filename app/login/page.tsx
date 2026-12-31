import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/google-button";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";
import { getSession, safeNext } from "@/lib/supabase";
import { LoginForm } from "./login-form";

/** The Google button appears as soon as Google is switched on in Supabase. */
async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      cache: "no-store",
    });
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if ((await getSession()).userId) redirect(next);
  return (
    <div className="mx-auto max-w-sm py-8">
      {params.error && (
        <p role="alert" className="mb-6 text-red-700">
          Google sign-in did not finish. Please try again.
        </p>
      )}
      {(await googleEnabled()) && (
        <div className="mb-8 border-b border-neutral-200 pb-8">
          <GoogleButton next={next} />
        </div>
      )}
      <LoginForm next={next} />
    </div>
  );
}
