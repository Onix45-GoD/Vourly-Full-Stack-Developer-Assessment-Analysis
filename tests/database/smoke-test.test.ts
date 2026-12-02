import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type Migration,
  SQL_STATE,
  attemptScript,
  createTestDatabase,
  readMigrations,
  readSmokeTest,
} from "./support/test-database";

// Runs supabase/tests/delivery_requests_smoke_test.sql, the same file that is
// pasted into the Supabase SQL Editor, against a fresh local database.

const smokeTest = readSmokeTest();

describe("SQL smoke test on a fresh database", () => {
  let database: PGlite;

  beforeAll(async () => {
    database = await createTestDatabase();
  });

  afterAll(async () => {
    await database.close();
  });

  it("completes with no failed check and reports no leftover rows", async () => {
    const results = await database.exec(smokeTest);
    const finalRow = results.at(-1)?.rows[0] as Record<string, unknown> | undefined;

    expect(finalRow?.result).toBe("delivery_requests smoke test completed with no failed check");
    expect(Number(finalRow?.leftover_test_rows)).toBe(0);
  });

  it("leaves the table empty, because everything is rolled back", async () => {
    const { rows } = await database.query<{ n: number }>(
      "select count(*)::int as n from public.delivery_requests",
    );
    expect(rows[0]?.n).toBe(0);
  });

  it("leaves the trigger enabled", async () => {
    const { rows } = await database.query<{ tgenabled: string }>(
      "select tgenabled from pg_trigger where tgname = 'delivery_requests_populate_derived_fields'",
    );
    expect(rows[0]?.tgenabled).toBe("O");
  });

  it("leaves the session as the owner with no JWT claims set", async () => {
    const { rows } = await database.query<{ is_owner: boolean; claims: string | null }>(
      "select current_user = session_user as is_owner, current_setting('request.jwt.claims', true) as claims",
    );
    expect(rows[0]?.is_owner).toBe(true);
    expect(rows[0]?.claims ?? "").toBe("");
  });

  it("can be run a second time with the same result", async () => {
    const results = await database.exec(smokeTest);
    const finalRow = results.at(-1)?.rows[0] as Record<string, unknown> | undefined;
    expect(Number(finalRow?.leftover_test_rows)).toBe(0);
  });
});

// A test that cannot fail proves nothing. Each case below breaks one migration
// in one way and checks that the smoke test then fails. Expected: every broken
// migration is caught.

const [schemaMigration, accessMigration] = readMigrations();

type Mutation = [
  description: string,
  target: "schema" | "access",
  mutate: (sql: string) => string,
];

/** Inserts extra SQL just before the migration's final COMMIT. */
function beforeCommit(extra: string) {
  return (sql: string) => sql.replace(/\ncommit;\s*$/, () => `\n${extra}\ncommit;\n`);
}

const TABLE = "public.delivery_requests";
const INPUT_GRANT = "grant insert (customer_name, phone, zip_code, bale_type, bale_count)";
const STAFF_CHECK = "(((select auth.jwt()) -> 'app_metadata') ->> 'role') = 'staff'";

const mutations: Mutation[] = [
  // Access control (Stage 8 migration).
  ["anon is granted SELECT", "access", beforeCommit(`grant select on table ${TABLE} to anon;`)],
  ["PUBLIC is granted SELECT", "access", beforeCommit(`grant select on table ${TABLE} to public;`)],
  ["INSERT is granted on the whole table", "access", (sql) => sql.replace(INPUT_GRANT, "grant insert")],
  ["INSERT is also granted on delivery_fee_cents", "access", (sql) => sql.replace(INPUT_GRANT, "grant insert (customer_name, phone, zip_code, bale_type, bale_count, delivery_fee_cents)")],
  ["INSERT is also granted on id", "access", (sql) => sql.replace(INPUT_GRANT, "grant insert (id, customer_name, phone, zip_code, bale_type, bale_count)")],
  ["INSERT is missing a customer column", "access", (sql) => sql.replace(INPUT_GRANT, "grant insert (customer_name, phone, zip_code, bale_type)")],
  ["authenticated is granted UPDATE", "access", beforeCommit(`grant update on table ${TABLE} to authenticated;`)],
  ["authenticated is granted DELETE", "access", beforeCommit(`grant delete on table ${TABLE} to authenticated;`)],
  ["authenticated is granted UPDATE on one column", "access", beforeCommit(`grant update (bale_count) on table ${TABLE} to authenticated;`)],
  ["authenticated is not granted SELECT", "access", (sql) => sql.replace(/grant select\s+on table public\.delivery_requests\s+to authenticated;/, "")],
  ["staff check reads user_metadata", "access", (sql) => sql.replace(STAFF_CHECK, "(((select auth.jwt()) -> 'user_metadata') ->> 'role') = 'staff'")],
  ["staff check accepts any role value", "access", (sql) => sql.replace(STAFF_CHECK, "(((select auth.jwt()) -> 'app_metadata') ->> 'role') is not null")],
  ["staff check reads the top-level role claim", "access", (sql) => sql.replace(STAFF_CHECK, "((select auth.jwt()) ->> 'role') = 'staff'")],
  ["staff check is case-insensitive", "access", (sql) => sql.replace(STAFF_CHECK, "lower(((select auth.jwt()) -> 'app_metadata') ->> 'role') = 'staff'")],
  ["SELECT policy lets every signed-in user read", "access", (sql) => sql.replace(STAFF_CHECK, "true")],
  ["SELECT policy also applies to anon", "access", (sql) => sql.replace("for select\n  to authenticated", "for select\n  to anon, authenticated")],
  ["INSERT policy is missing", "access", (sql) => sql.replace(/create policy "Customers can submit delivery requests"[\s\S]*?with check \(true\);/, "")],
  ["INSERT policy covers authenticated only", "access", (sql) => sql.replace("for insert\n  to anon, authenticated", "for insert\n  to authenticated")],
  ["an UPDATE policy is added", "access", beforeCommit(`create policy "extra" on ${TABLE} for update to authenticated using (true) with check (true);`)],
  ["a DELETE policy is added", "access", beforeCommit(`create policy "extra" on ${TABLE} for delete to authenticated using (true);`)],
  ["a second, broader SELECT policy is added", "access", beforeCommit(`create policy "extra" on ${TABLE} for select to authenticated using (true);`)],
  ["row level security is disabled", "access", beforeCommit(`alter table ${TABLE} disable row level security;`)],
  ["EXECUTE on the trigger function is granted to anon", "access", beforeCommit("grant execute on function public.populate_delivery_request_derived_fields() to anon;")],

  // Delivery rules and constraints (Stage 7 migration), to show those checks still bite.
  ["trigger: 25.0 boundary made exclusive", "schema", (sql) => sql.replace("if v_distance_miles <= 25.0 then", "if v_distance_miles < 25.0 then")],
  ["trigger and constraints: Zone 1 fee changed", "schema", (sql) => sql.replaceAll("4000", "4500")],
  ["trigger and constraints: Zone 2 two-string minimum changed", "schema", (sql) => sql.replaceAll("when '2-string' then 40 end", "when '2-string' then 39 end")],
  ["trigger: id not regenerated", "schema", (sql) => sql.replace("new.id := pg_catalog.gen_random_uuid();", "")],
  ["constraint: NULL lets a custom_quote claim through", "schema", (sql) => sql.replace("coalesce(zone = 'custom', false)", "zone = 'custom'")],
  ["constraint: ZIP pattern not anchored at the end", "schema", (sql) => sql.replace("'^[0-9]{5}$'", () => "'^[0-9]{5}'")],
  ["trigger is not created", "schema", (sql) => sql.replace(/create trigger delivery_requests_populate_derived_fields[\s\S]*?;\n/, "")],
];

describe("the smoke test fails when a migration is broken", () => {
  it.each(mutations)("%s", async (_description, target, mutate) => {
    const original = target === "schema" ? schemaMigration : accessMigration;
    const mutatedSql = mutate(original!.sql);
    // Guard against a mutation that silently changes nothing.
    expect(mutatedSql, "the mutation must change the migration").not.toBe(original!.sql);

    const migrations: Migration[] = [
      target === "schema" ? { ...schemaMigration!, sql: mutatedSql } : schemaMigration!,
      target === "access" ? { ...accessMigration!, sql: mutatedSql } : accessMigration!,
    ];

    const database = await createTestDatabase({ migrations });
    try {
      const result = await attemptScript(database, smokeTest);
      expect(result.ok, "the smoke test must fail for a broken migration").toBe(false);
      expect(result.sqlState).not.toBe(SQL_STATE.success);
    } finally {
      await database.close();
    }
  });
});
