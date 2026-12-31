import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "~": fileURLToPath(new URL("./app", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // The RLS suite boots an in-process Postgres (PGlite) and applies every migration.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
