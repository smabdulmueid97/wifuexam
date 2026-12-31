import { createContext, data, redirect, type RouterContextProvider } from "react-router";
import type { PostgrestError } from "@supabase/supabase-js";
import { createSupabase, type Supabase } from "./supabase.server";

type Ctx = Readonly<RouterContextProvider>;

interface SessionUser {
  id: string;
  name: string;
}

const supabaseContext = createContext<Supabase>();
const userContext = createContext<SessionUser | null>(null);

/** Root middleware: verifies the session and passes refreshed cookies to the browser. */
export async function sessionMiddleware(
  { request, context }: { request: Request; context: Ctx },
  next: () => Promise<Response>,
): Promise<Response> {
  const { supabase, headers } = createSupabase(request);
  context.set(supabaseContext, supabase);
  try {
    const claims = (await supabase.auth.getClaims()).data?.claims;
    if (claims?.sub) {
      const name = (claims.user_metadata as { full_name?: unknown } | undefined)?.full_name;
      context.set(userContext, {
        id: claims.sub,
        name: typeof name === "string" && name ? name : (claims.email ?? "Account"),
      });
    }
  } catch {
    // An invalid or expired session simply means "not signed in".
  }

  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  headers.forEach((value, key) => {
    if (key.toLowerCase() !== "set-cookie") response.headers.set(key, value);
  });
  for (const cookie of headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
}

export function getSupabase(context: Ctx): Supabase {
  return context.get(supabaseContext);
}

export function getUser(context: Ctx): SessionUser | null {
  return context.get(userContext);
}

/** Sends visitors to the login page and brings them back afterwards. */
export function requireUser(context: Ctx, request: Request): SessionUser {
  const user = getUser(context);
  if (!user) {
    const path = new URL(request.url).pathname.replace(/\.data$/, "");
    throw redirect(`/login?next=${encodeURIComponent(path)}`);
  }
  return user;
}

export async function isAdmin(context: Ctx): Promise<boolean> {
  if (!getUser(context)) return false;
  const { data: result } = await getSupabase(context).rpc("is_admin");
  return result === true;
}

/** Page-level check. The database enforces the same rule on every query. */
export async function requireAdmin(context: Ctx, request: Request): Promise<Supabase> {
  requireUser(context, request);
  if (!(await isAdmin(context))) throw data(null, { status: 403 });
  return getSupabase(context);
}

/** Only same-site paths, so a login link cannot send people to another website. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && /^\/(?![/\\])/.test(value) && value.length < 500
    ? value
    : "/";
}

/** Rejects form posts coming from other websites. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("Origin");
  if (origin && URL.parse(origin)?.host !== new URL(request.url).host) {
    throw data(null, { status: 403 });
  }
}

export function throwDbError(error: PostgrestError | null): void {
  if (!error) return;
  console.error("Database error", error.code, error.message);
  const status =
    error.code === "42501" ? 403 : /^(P0002|PGRST116|22P02)$/.test(error.code) ? 404 : 500;
  throw data(null, { status });
}
