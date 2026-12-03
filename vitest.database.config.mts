import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = dirname(fileURLToPath(import.meta.url));

// Database tests: the real migrations and SQL smoke test, run on PGlite
// (PostgreSQL compiled to WebAssembly). No Docker, no PostgreSQL server and no
// Supabase project or credentials are needed.
//
// These tests prove the SQL. They do not exercise Supabase Auth, API keys or
// PostgREST; see tests/database/support/test-database.ts.
export default defineConfig({
  resolve: {
    alias: { "@": rootDir },
  },
  test: {
    environment: "node",
    include: ["tests/database/**/*.test.ts"],
    // Starting a WebAssembly PostgreSQL takes about a second per database.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
