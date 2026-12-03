import { describe, expect, it } from "vitest";
import {
  ANONYMOUS,
  ORDINARY_USER,
  SQL_STATE,
  STAFF_USER,
  attemptScript,
  createTestDatabase,
  inRolledBackTransaction,
  readMigrations,
  withoutSqlComments,
} from "./support/test-database";

const migrations = readMigrations();
const [schemaMigration, accessMigration] = migrations;

describe("migration files", () => {
  it("are the two expected files, in order", () => {
    expect(migrations.map((migration) => migration.name)).toStrictEqual([
      "20261202140000_create_delivery_requests.sql",
      "20261202150000_secure_delivery_requests_access.sql",
    ]);
  });

  it.each(migrations)("$name contains nothing destructive or privileged", ({ sql }) => {
    const executed = withoutSqlComments(sql).toLowerCase();
    expect(executed).not.toMatch(/\bdrop\s/);
    expect(executed).not.toMatch(/\btruncate\s/);
    expect(executed).not.toMatch(/\bdelete\s+from\b/);
    expect(executed).not.toMatch(/disable\s+row\s+level\s+security/);
    expect(executed).not.toMatch(/security\s+definer/);
    // service_role is never granted, revoked or named in a policy.
    expect(executed).not.toContain("service_role");
    // Supabase's auth schema is used, never created or changed.
    expect(executed).not.toMatch(/create\s+schema/);
    expect(executed).not.toMatch(/(create|replace|alter|drop)\s+(or\s+replace\s+)?function\s+auth\./);
  });

  it("the access migration reads the staff role from app_metadata only", () => {
    const executed = withoutSqlComments(accessMigration!.sql);
    expect(executed).toContain("app_metadata");
    expect(executed).not.toContain("user_metadata");
  });

  it.each(migrations)("$name manages its own transaction", ({ sql }) => {
    const statements = withoutSqlComments(sql).trim();
    expect(statements.startsWith("begin;")).toBe(true);
    expect(statements.endsWith("commit;")).toBe(true);
  });
});

describe("applying the migrations", () => {
  it("runs on the pinned PGlite build of PostgreSQL 19", async () => {
    const database = await createTestDatabase();
    try {
      const { rows } = await database.query<{ version: string }>("select version() as version");
      // Documented in docs/progress.md. If this changes, the documentation must too.
      expect(rows[0]?.version).toMatch(/^PostgreSQL 19\.\d+ \(PGlite 0\.6\.1\)/);
    } finally {
      await database.close();
    }
  });

  it("the schema migration alone leaves the table unreachable (fail closed)", async () => {
    const database = await createTestDatabase({ migrations: [schemaMigration!] });
    try {
      const { rows } = await database.query<{ rls: boolean; policies: number }>(
        `select (select relrowsecurity from pg_class where oid = 'public.delivery_requests'::regclass) as rls,
                (select count(*)::int from pg_policies where tablename = 'delivery_requests') as policies`,
      );
      expect(rows[0]).toStrictEqual({ rls: true, policies: 0 });

      await inRolledBackTransaction(database, async (session) => {
        for (const identity of [ANONYMOUS, ORDINARY_USER, STAFF_USER]) {
          const insert = await session.insertRequest(identity, {
            customerName: "DB TEST fail closed",
            zipCode: "32696",
            baleType: "3-string",
            baleCount: 10,
          });
          expect(insert.sqlState).toBe(SQL_STATE.insufficientPrivilege);

          const select = await session.as(identity, "select count(*) from public.delivery_requests");
          expect(select.sqlState).toBe(SQL_STATE.insufficientPrivilege);
        }
      });
    } finally {
      await database.close();
    }
  });

  it("both migrations apply to a fresh database", async () => {
    const database = await createTestDatabase();
    try {
      const { rows } = await database.query<{ columns: number; policies: number; triggers: number }>(
        `select (select count(*)::int from information_schema.columns
                 where table_schema = 'public' and table_name = 'delivery_requests') as columns,
                (select count(*)::int from pg_policies where tablename = 'delivery_requests') as policies,
                (select count(*)::int from pg_trigger
                 where tgrelid = 'public.delivery_requests'::regclass and not tgisinternal) as triggers`,
      );
      expect(rows[0]).toStrictEqual({ columns: 13, policies: 2, triggers: 1 });
    } finally {
      await database.close();
    }
  });

  it("applying the schema migration twice fails and changes nothing", async () => {
    const database = await createTestDatabase();
    try {
      const second = await attemptScript(database, schemaMigration!.sql);
      expect(second.ok).toBe(false);
      expect(second.sqlState).toBe(SQL_STATE.duplicateTable);

      const { rows } = await database.query<{ policies: number; tables: number }>(
        `select (select count(*)::int from pg_policies where tablename = 'delivery_requests') as policies,
                (select count(*)::int from pg_tables
                 where schemaname = 'public' and tablename = 'delivery_requests') as tables`,
      );
      expect(rows[0]).toStrictEqual({ policies: 2, tables: 1 });
    } finally {
      await database.close();
    }
  });

  it("applying the access migration twice fails and changes nothing", async () => {
    const database = await createTestDatabase();
    try {
      const second = await attemptScript(database, accessMigration!.sql);
      expect(second.ok).toBe(false);
      expect(second.sqlState).toBe(SQL_STATE.duplicateObject);

      const { rows } = await database.query<{ policies: number; anon_select: boolean }>(
        `select (select count(*)::int from pg_policies where tablename = 'delivery_requests') as policies,
                has_table_privilege('anon', 'public.delivery_requests', 'SELECT') as anon_select`,
      );
      expect(rows[0]).toStrictEqual({ policies: 2, anon_select: false });
    } finally {
      await database.close();
    }
  });

  it("the access migration leaves service_role exactly as it found it", async () => {
    const privilegesOf = `
      select coalesce(array_agg(distinct a.privilege_type order by a.privilege_type), '{}') as privileges
      from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.delivery_requests'::regclass and a.grantee = 'service_role'::regrole`;

    const before = await createTestDatabase({ migrations: [schemaMigration!] });
    const after = await createTestDatabase();
    try {
      const beforeRows = (await before.query<{ privileges: string[] }>(privilegesOf)).rows;
      const afterRows = (await after.query<{ privileges: string[] }>(privilegesOf)).rows;
      expect(afterRows[0]?.privileges).toStrictEqual(beforeRows[0]?.privileges);
      // In this harness service_role starts with the automatic grants, so this is not an empty comparison.
      expect(beforeRows[0]?.privileges).toContain("SELECT");

      const { rows } = await after.query<{ named: number }>(
        "select count(*)::int as named from pg_policies where tablename = 'delivery_requests' and 'service_role' = any (roles::text[])",
      );
      expect(rows[0]?.named).toBe(0);
    } finally {
      await before.close();
      await after.close();
    }
  });
});
