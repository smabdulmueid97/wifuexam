// Full data backup of the GovtExam database (all tables in the "public" schema) to JSON.
//
//   1. Put SUPABASE_DB_URL in a `.env` file (see .env.example).
//   2. Run:  npm run db:backup
//   3. Files are written to backups/<date>/<table>.json  (git-ignored — keep them somewhere safe).
//
// The free Supabase plan has no automatic backups, so run this weekly.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL is missing. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const PAGE = 5000;
const client = new pg.Client({
  connectionString: url,
  ssl:
    url.includes("localhost") || url.includes("127.0.0.1") ? false : { rejectUnauthorized: false },
});
await client.connect();

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dir = join("backups", stamp);
mkdirSync(dir, { recursive: true });

const { rows: tables } = await client.query(
  `select table_name from information_schema.tables
   where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
);

let total = 0;
for (const { table_name: table } of tables) {
  const all = [];
  for (let offset = 0; ; offset += PAGE) {
    const { rows } = await client.query(
      `select * from public."${table}" order by 1 limit ${PAGE} offset ${offset}`,
    );
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  writeFileSync(join(dir, `${table}.json`), JSON.stringify(all, null, 1));
  total += all.length;
  console.log(`${table}: ${all.length} rows`);
}

// Account e-mails (no passwords) so you know who your users are if you ever need to migrate.
const { rows: users } = await client.query(
  `select id, email, created_at from auth.users order by created_at`,
);
writeFileSync(join(dir, "auth_users.json"), JSON.stringify(users, null, 1));
console.log(`auth.users (id, email): ${users.length} rows`);

await client.end();
console.log(`\nBackup complete: ${total} rows in ${tables.length} tables → ${dir}`);
