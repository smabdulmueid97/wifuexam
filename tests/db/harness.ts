/**
 * In-process Postgres (PGlite) that mimics the parts of Supabase our migrations rely on:
 * the `auth` schema, `auth.users`, `auth.uid()`, the `anon`/`authenticated` roles and the
 * `extensions` schema. Every migration in supabase/migrations is applied in order, so the
 * tests exercise the exact SQL that is deployed.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

const SUPABASE_BOOTSTRAP = `
  create schema if not exists extensions;
  create schema if not exists auth;
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public, extensions, auth to anon, authenticated, service_role;

  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_app_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );

  create function auth.uid() returns uuid language sql stable as $$
    select nullif(
      coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      ), '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  -- Owned by the older app that shares this Supabase project.
  create table public.profiles (id uuid primary key references auth.users, role text not null default 'user');
  create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
  $$;

  -- Supabase grants everything on new public tables by default; the migrations must
  -- narrow this down themselves, so reproduce the default here.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export type Db = PGlite;

export async function createDb(): Promise<Db> {
  const db = await PGlite.create();
  await db.exec(SUPABASE_BOOTSTRAP);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
  }
  return db;
}

/** Creates a signed-up user, as Supabase Auth would. */
export async function createUser(db: Db, email: string, role = "user"): Promise<string> {
  const res = await db.query<{ id: string }>(
    `insert into auth.users (email) values ($1) returning id`,
    [email],
  );
  const id = res.rows[0]!.id;
  await db.query(`insert into public.profiles (id, role) values ($1, $2)`, [id, role]);
  return id;
}

/**
 * Runs a query as an API caller: `null` = anonymous visitor, otherwise the given user id
 * with the `authenticated` role, exactly like PostgREST does on Supabase.
 */
export async function as<T = Record<string, unknown>>(
  db: Db,
  userId: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const claims = userId ? JSON.stringify({ sub: userId, role: "authenticated" }) : "";
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await db.exec(`set role ${userId ? "authenticated" : "anon"}`);
  try {
    const res = await db.query<T>(sql, params);
    return res.rows;
  } finally {
    await db.exec(`reset role`);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}
