import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Local database test harness.
 *
 * Each call to `createTestDatabase()` starts a fresh, in-memory PostgreSQL
 * (PGlite: PostgreSQL compiled to WebAssembly), sets it up to resemble a
 * Supabase project, and applies the real migration files from
 * supabase/migrations.
 *
 * WHAT THIS IS NOT. It is not Supabase. Nothing here issues or verifies a real
 * JWT, checks an API key, or sends a request through PostgREST. Role switching
 * and JWT claims are simulated with SET LOCAL ROLE and a session setting. The
 * PostgreSQL version also differs from a hosted project's. These tests prove
 * the SQL; hosted behaviour is verified separately against a real project.
 */

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

export const SMOKE_TEST_PATH = join(
  process.cwd(),
  "supabase",
  "tests",
  "delivery_requests_smoke_test.sql",
);

export interface Migration {
  name: string;
  sql: string;
}

/** The real migration files, in the order Supabase applies them (by filename). */
export function readMigrations(): Migration[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), "utf8") }));
}

export function readSmokeTest(): string {
  return readFileSync(SMOKE_TEST_PATH, "utf8");
}

/** Removes `--` line comments, for checks on what a migration actually executes. */
export function withoutSqlComments(sql: string): string {
  return sql
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");
}

/**
 * Roles and default privileges that imitate a hosted Supabase project.
 *
 * The default privileges matter: on many Supabase projects a new table or
 * function is automatically granted to the API roles. Granting everything here
 * means the migrations' REVOKE statements are genuinely exercised, instead of
 * passing only because nothing was granted to begin with.
 */
const SUPABASE_LIKE_ROLES = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/**
 * TEST-ONLY stand-in for Supabase's auth schema.
 *
 * The body of auth.jwt() is copied from Supabase's own definition
 * (supabase/auth, migration 20220531120530_add_auth_jwt_function): it returns
 * the JWT claims that the API gateway places in a session setting. It exists
 * only in this harness. No migration in this repository creates or replaces
 * anything in the auth schema.
 */
const AUTH_SCHEMA_SHIM = `
  create schema auth;

  create function auth.jwt()
  returns jsonb
  language sql stable
  as $$
    select
      coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
      )::jsonb
  $$;

  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.jwt() to anon, authenticated, service_role;
`;

export interface TestDatabaseOptions {
  /** Migrations to apply. Defaults to every file in supabase/migrations. */
  migrations?: Migration[];
}

export async function createTestDatabase(
  options: TestDatabaseOptions = {},
): Promise<PGlite> {
  const database = new PGlite();
  await database.exec(SUPABASE_LIKE_ROLES);
  await database.exec(AUTH_SCHEMA_SHIM);
  for (const migration of options.migrations ?? readMigrations()) {
    await database.exec(migration.sql);
  }
  return database;
}

export type ApiRole = "anon" | "authenticated";

/** Who a statement runs as: an API role plus the claims of its (simulated) JWT. */
export interface Identity {
  role: ApiRole;
  /** JWT claims. Omit for a request with no token. */
  claims?: Record<string, unknown>;
}

export const ANONYMOUS: Identity = { role: "anon" };

/** A signed-in user with no staff role. */
export const ORDINARY_USER: Identity = {
  role: "authenticated",
  claims: {
    role: "authenticated",
    sub: "00000000-0000-4000-8000-0000000000a1",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
  },
};

/** Staff: the role sits in app_metadata, which only the project's secret key can set. */
export const STAFF_USER: Identity = {
  role: "authenticated",
  claims: {
    role: "authenticated",
    sub: "00000000-0000-4000-8000-0000000000a3",
    app_metadata: { provider: "email", providers: ["email"], role: "staff" },
    user_metadata: {},
  },
};

export type Row = Record<string, unknown>;

export interface StatementResult {
  ok: boolean;
  /** "00000" on success, otherwise the PostgreSQL error code. */
  sqlState: string;
  rows: Row[];
  /** First line of the error message, when the statement failed. */
  message?: string;
}

/** SQLSTATE values the tests refer to by name. */
export const SQL_STATE = {
  success: "00000",
  insufficientPrivilege: "42501",
  checkViolation: "23514",
  notNullViolation: "23502",
  numericValueOutOfRange: "22003",
  duplicateTable: "42P07",
  duplicateObject: "42710",
  featureNotSupported: "0A000",
} as const;

function describeError(error: unknown): { sqlState: string; message: string } {
  const candidate = error as { code?: unknown; message?: unknown };
  return {
    sqlState: typeof candidate.code === "string" ? candidate.code : "unknown",
    message: String(candidate.message ?? error).split("\n")[0] ?? "",
  };
}

/** Runs a script that is expected to fail, without leaving a transaction open. */
export async function attemptScript(
  database: PGlite,
  sql: string,
): Promise<StatementResult> {
  try {
    await database.exec(sql);
    return { ok: true, sqlState: SQL_STATE.success, rows: [] };
  } catch (error) {
    // A failed script may leave its own transaction open, or a role switched.
    await database.exec("rollback").catch(() => undefined);
    await database.exec("reset role").catch(() => undefined);
    return { ok: false, rows: [], ...describeError(error) };
  }
}

export class Session {
  constructor(private readonly database: PGlite) {}

  /** Runs a statement as the table owner, bypassing grants and policies. */
  async asOwner(sql: string, params: unknown[] = []): Promise<Row[]> {
    const result = await this.database.query<Row>(sql, params);
    return result.rows;
  }

  /**
   * Runs one statement as an API role with simulated JWT claims, the way a
   * request arrives through the Supabase Data API. The role and claims are
   * always cleared afterwards, whether the statement succeeds or fails.
   */
  async as(
    identity: Identity,
    sql: string,
    params: unknown[] = [],
  ): Promise<StatementResult> {
    const claims = identity.claims === undefined ? "" : JSON.stringify(identity.claims);
    await this.database.exec("savepoint statement_as_role");
    try {
      await this.database.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await this.database.exec(`set local role ${identity.role}`);
      const result = await this.database.query<Row>(sql, params);
      await this.database.exec("reset role");
      await this.database.query("select set_config('request.jwt.claims', '', true)");
      await this.database.exec("release savepoint statement_as_role");
      return { ok: true, sqlState: SQL_STATE.success, rows: result.rows };
    } catch (error) {
      // Rolling back to the savepoint also undoes the role and the claims,
      // because both were set after it.
      await this.database.exec("rollback to savepoint statement_as_role");
      await this.database.exec("release savepoint statement_as_role");
      return { ok: false, rows: [], ...describeError(error) };
    }
  }

  /** Inserts the five customer columns as the given identity, with no RETURNING. */
  insertRequest(
    identity: Identity,
    request: {
      customerName: string;
      phone?: string;
      zipCode: string;
      baleType: string;
      baleCount: number;
    },
  ): Promise<StatementResult> {
    return this.as(
      identity,
      `insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count)
       values ($1, $2, $3, $4, $5)`,
      [
        request.customerName,
        request.phone ?? TEST_PHONE,
        request.zipCode,
        request.baleType,
        request.baleCount,
      ],
    );
  }
}

/** A synthetic number in the reserved 555-01xx range. Never a real customer's. */
export const TEST_PHONE = "+13525550100";

/**
 * Runs `work` inside one transaction and always rolls it back, so every test
 * starts from an empty table and leaves nothing behind.
 */
export async function inRolledBackTransaction<T>(
  database: PGlite,
  work: (session: Session) => Promise<T>,
): Promise<T> {
  await database.exec("begin");
  try {
    return await work(new Session(database));
  } finally {
    await database.exec("rollback");
  }
}
