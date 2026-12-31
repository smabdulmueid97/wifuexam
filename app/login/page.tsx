import { redirect } from "next/navigation";
import { getSession, safeNext } from "@/lib/supabase";
import { LoginForm } from "./login-form";

export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  if ((await getSession()).userId) redirect(next);
  return <LoginForm next={next} />;
}
