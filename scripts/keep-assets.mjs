// Runs before each deploy. Adds the CSS and JS files of recent deploys to the new build, so a
// page from the previous version still finds its files while Cloudflare switches over.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";

const BUILD = "dist/client/_next/static";
const KEPT = "node_modules/.cache/wifu-assets";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const files = (dir) =>
  readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile());

if (!existsSync(BUILD)) throw new Error("Run the build first.");
mkdirSync(KEPT, { recursive: true });
const current = files(BUILD);
cpSync(BUILD, KEPT, { recursive: true });
const now = new Date();
for (const file of current) utimesSync(join(KEPT, file), now, now);
for (const file of files(KEPT)) {
  if (now.getTime() - statSync(join(KEPT, file)).mtimeMs > MAX_AGE) rmSync(join(KEPT, file));
}
cpSync(KEPT, BUILD, { recursive: true, force: false });
console.log(`Kept ${files(BUILD).length - current.length} files from earlier deploys.`);
