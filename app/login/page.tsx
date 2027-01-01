import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/google-button";
import { getSession, safeNext } from "@/lib/supabase";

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
      <h1 className="mb-6 text-2xl font-semibold">Sign in</h1>
      {params.error && (
        <p role="alert" className="mb-6 text-red-700">
          Google sign-in did not finish. Please try again.
        </p>
      )}
      <GoogleButton next={next} />
    </div>
  );
}
