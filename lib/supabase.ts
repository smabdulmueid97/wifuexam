import { createServerClient } from "@supabase/ssr";
import type { PostgrestError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

export async function getSupabase() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Pages cannot set cookies; proxy.ts already refreshed them.
        }
      },
    },
  });
}

/** The Supabase client plus the signed-in user's id, or null for visitors. Once per page view. */
export const getSession = cache(async () => {
  const supabase = await getSupabase();
  const { data } = await supabase.auth.getClaims();
  return { supabase, userId: data?.claims?.sub ?? null };
});

export async function requireUser(next: string) {
  const { supabase, userId } = await getSession();
  if (!userId) redirect(`/login?next=${encodeURIComponent(next)}`);
  return supabase;
}

/** Page-level check. The database enforces the same rule on every query. */
export async function requireAdmin() {
  const supabase = await requireUser("/admin");
  const { data } = await supabase.rpc("is_admin");
  if (data !== true) notFound();
  return supabase;
}

/** Only same-site paths, so a login link cannot send people to another website. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) && value.length < 500
    ? value
    : "/";
}

export function throwDbError(error: PostgrestError | null): void {
  if (!error) return;
  console.error("Database error", error.code, error.message);
  if (/^(P0002|PGRST116|22P02)$/.test(error.code)) notFound();
  throw new Error("Database error");
}
