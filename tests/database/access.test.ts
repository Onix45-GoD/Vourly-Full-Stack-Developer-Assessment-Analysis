import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ANONYMOUS,
  type Identity,
  ORDINARY_USER,
  SQL_STATE,
  STAFF_USER,
  type Session,
  TEST_PHONE,
  createTestDatabase,
  inRolledBackTransaction,
} from "./support/test-database";

// Access control, tested one scenario at a time from the point of view of each
// kind of caller. Every test runs in its own rolled-back transaction, so it
// starts with an empty table. All data is synthetic.
//
// The role and JWT claims are simulated (see support/test-database.ts). These
// tests show what the grants and policies allow. They do not show that
// Supabase Auth or PostgREST deliver the role and claims this way.

let database: PGlite;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

const run = <T>(work: (session: Session) => Promise<T>) =>
  inRolledBackTransaction(database, work);

const VALID_REQUEST = {
  customerName: "DB TEST customer",
  zipCode: "32696",
  baleType: "3-string",
  baleCount: 10,
} as const;

const INSERT_COLUMNS = "customer_name, phone, zip_code, bale_type, bale_count";
const INSERT_VALUES = `'DB TEST customer', '${TEST_PHONE}', '34470', '2-string', 5`;

/** Seeds two rows as the owner, representing other customers' requests. */
async function seedOtherCustomers(session: Session): Promise<void> {
  await session.asOwner(
    `insert into public.delivery_requests (${INSERT_COLUMNS}) values
       ('DB TEST other customer one', '+13525550101', '32696', '3-string', 12),
       ('DB TEST other customer two', '+13525550102', '32601', '2-string', 3)`,
  );
}

const PROTECTED_COLUMNS: Array<[column: string, forgedValue: string]> = [
  ["id", "'00000000-0000-4000-8000-000000000001'"],
  ["created_at", "'2001-01-01 00:00:00+00'"],
  ["outcome", "'eligible'"],
  ["distance_miles", "1.0"],
  ["zone", "'zone_1'"],
  ["delivery_fee_cents", "0"],
  ["minimum_bales", "1"],
  ["additional_bales", "0"],
];

describe("anonymous customer", () => {
  it("can insert a request using the five customer columns", () =>
    run(async (session) => {
      const result = await session.insertRequest(ANONYMOUS, VALID_REQUEST);
      expect(result.sqlState).toBe(SQL_STATE.success);

      const rows = await session.asOwner("select count(*)::int as n from public.delivery_requests");
      expect(rows[0]?.n).toBe(1);
    }));

  it("gets database-calculated values, not their own", () =>
    run(async (session) => {
      await session.insertRequest(ANONYMOUS, { ...VALID_REQUEST, zipCode: "34470", baleType: "2-string", baleCount: 39 });
      const [row] = await session.asOwner(
        `select outcome, distance_miles::text as distance_miles, zone, delivery_fee_cents, minimum_bales, additional_bales,
                id is not null as has_id, created_at = now() as created_now
         from public.delivery_requests`,
      );
      expect(row).toStrictEqual({
        outcome: "below_minimum",
        distance_miles: "40.0",
        zone: "zone_2",
        delivery_fee_cents: 5500,
        minimum_bales: 40,
        additional_bales: 1,
        has_id: true,
        created_now: true,
      });
    }));

  it.each(PROTECTED_COLUMNS)("cannot supply %s", (column, forgedValue) =>
    run(async (session) => {
      const result = await session.as(
        ANONYMOUS,
        `insert into public.delivery_requests (${INSERT_COLUMNS}, ${column}) values (${INSERT_VALUES}, ${forgedValue})`,
      );
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);

      const rows = await session.asOwner("select count(*)::int as n from public.delivery_requests");
      expect(rows[0]?.n).toBe(0);
    }));

  it("cannot read the inserted row back with RETURNING", () =>
    run(async (session) => {
      for (const returning of ["id", "*", "outcome, delivery_fee_cents", "customer_name"]) {
        const result = await session.as(
          ANONYMOUS,
          `insert into public.delivery_requests (${INSERT_COLUMNS}) values (${INSERT_VALUES}) returning ${returning}`,
        );
        expect(result.sqlState, `returning ${returning}`).toBe(SQL_STATE.insufficientPrivilege);
      }
    }));

  it("cannot read any request, including other customers' phone numbers", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      for (const query of [
        "select * from public.delivery_requests",
        "select count(*) from public.delivery_requests",
        "select phone from public.delivery_requests",
        "select customer_name, phone from public.delivery_requests where zip_code = '32696'",
        "select id from public.delivery_requests limit 1",
      ]) {
        const result = await session.as(ANONYMOUS, query);
        expect(result.sqlState, query).toBe(SQL_STATE.insufficientPrivilege);
        expect(result.rows).toStrictEqual([]);
      }
    }));

  it("cannot learn about other rows through an insert that selects from the table", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      const result = await session.as(
        ANONYMOUS,
        `insert into public.delivery_requests (${INSERT_COLUMNS})
         select customer_name, phone, zip_code, bale_type, bale_count from public.delivery_requests`,
      );
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));

  it("cannot update, delete or truncate", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      for (const statement of [
        "update public.delivery_requests set bale_count = 1",
        "update public.delivery_requests set delivery_fee_cents = 0",
        "update public.delivery_requests set customer_name = 'changed' where zip_code = '32696'",
        "delete from public.delivery_requests",
        "delete from public.delivery_requests where zip_code = '32696'",
        "truncate public.delivery_requests",
      ]) {
        const result = await session.as(ANONYMOUS, statement);
        expect(result.sqlState, statement).toBe(SQL_STATE.insufficientPrivilege);
      }
      const rows = await session.asOwner(
        "select count(*)::int as n, min(bale_count) as smallest from public.delivery_requests",
      );
      expect(rows[0]).toStrictEqual({ n: 2, smallest: 3 });
    }));

  it("cannot overwrite an existing row with an upsert", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      const result = await session.as(
        ANONYMOUS,
        `insert into public.delivery_requests (${INSERT_COLUMNS}) values (${INSERT_VALUES})
         on conflict (id) do update set bale_count = 999`,
      );
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));

  it("is still subject to the input constraints", () =>
    run(async (session) => {
      const cases: Array<[string, Parameters<Session["insertRequest"]>[1]]> = [
        ["phone not in E.164", { ...VALID_REQUEST, phone: "(352) 555-0100" }],
        ["four-digit ZIP", { ...VALID_REQUEST, zipCode: "3269" }],
        ["unknown bale type", { ...VALID_REQUEST, baleType: "4-string" }],
        ["zero bales", { ...VALID_REQUEST, baleCount: 0 }],
        ["101-character name", { ...VALID_REQUEST, customerName: "a".repeat(101) }],
        ["name with a leading space", { ...VALID_REQUEST, customerName: " DB TEST" }],
      ];
      for (const [label, request] of cases) {
        const result = await session.insertRequest(ANONYMOUS, request);
        expect(result.sqlState, label).toBe(SQL_STATE.checkViolation);
      }
    }));

  it("cannot call the trigger function", () =>
    run(async (session) => {
      const result = await session.as(ANONYMOUS, "select public.populate_delivery_request_derived_fields()");
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));

  it("gains nothing by sending staff claims", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      const impostor: Identity = { role: "anon", claims: STAFF_USER.claims };
      const result = await session.as(impostor, "select count(*) from public.delivery_requests");
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));
});

describe("signed-in user who is not staff", () => {
  it("can insert a request", () =>
    run(async (session) => {
      const result = await session.insertRequest(ORDINARY_USER, VALID_REQUEST);
      expect(result.sqlState).toBe(SQL_STATE.success);

      const [row] = await session.asOwner("select outcome, delivery_fee_cents from public.delivery_requests");
      expect(row).toStrictEqual({ outcome: "eligible", delivery_fee_cents: 4000 });
    }));

  it.each(PROTECTED_COLUMNS)("cannot supply %s", (column, forgedValue) =>
    run(async (session) => {
      const result = await session.as(
        ORDINARY_USER,
        `insert into public.delivery_requests (${INSERT_COLUMNS}, ${column}) values (${INSERT_VALUES}, ${forgedValue})`,
      );
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));

  it("sees zero rows, even their own request", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      await session.insertRequest(ORDINARY_USER, VALID_REQUEST);

      const result = await session.as(ORDINARY_USER, "select * from public.delivery_requests");
      expect(result.sqlState).toBe(SQL_STATE.success);
      expect(result.rows).toStrictEqual([]);

      const count = await session.as(ORDINARY_USER, "select count(*)::int as n from public.delivery_requests");
      expect(count.rows[0]?.n).toBe(0);
    }));

  it("cannot read the inserted row back with RETURNING", () =>
    run(async (session) => {
      const result = await session.as(
        ORDINARY_USER,
        `insert into public.delivery_requests (${INSERT_COLUMNS}) values (${INSERT_VALUES}) returning id`,
      );
      // The staff-only SELECT policy refuses the new row.
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
      const rows = await session.asOwner("select count(*)::int as n from public.delivery_requests");
      expect(rows[0]?.n).toBe(0);
    }));

  it("cannot update or delete", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      for (const statement of [
        "update public.delivery_requests set bale_count = 1",
        "delete from public.delivery_requests",
        "truncate public.delivery_requests",
      ]) {
        const result = await session.as(ORDINARY_USER, statement);
        expect(result.sqlState, statement).toBe(SQL_STATE.insufficientPrivilege);
      }
    }));

  // A user can write anything into their own user_metadata. None of these may
  // unlock reading. app_metadata must hold exactly the string "staff".
  const notStaff: Array<[string, Record<string, unknown> | undefined]> = [
    ["staff written into user_metadata", { role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { role: "staff" } }],
    ["staff in user_metadata and nothing else", { user_metadata: { role: "staff" } }],
    ["staff as the top-level role claim", { role: "staff", app_metadata: { provider: "email" } }],
    ["app_metadata role with different case", { app_metadata: { role: "Staff" } }],
    ["app_metadata role in upper case", { app_metadata: { role: "STAFF" } }],
    ["app_metadata role with a trailing space", { app_metadata: { role: "staff " } }],
    ["app_metadata role is another role", { app_metadata: { role: "customer" } }],
    ["app_metadata role is an array containing staff", { app_metadata: { role: ["staff"] } }],
    ["app_metadata role is an object", { app_metadata: { role: { role: "staff" } } }],
    ["app_metadata role is true", { app_metadata: { role: true } }],
    ["app_metadata roles (plural) lists staff", { app_metadata: { roles: ["staff"] } }],
    ["app_metadata is the string staff", { app_metadata: "staff" }],
    ["app_metadata is missing", { role: "authenticated" }],
    ["claims are an empty object", {}],
    ["there are no claims at all", undefined],
  ];

  it.each(notStaff)("sees zero rows when %s", (_label, claims) =>
    run(async (session) => {
      await seedOtherCustomers(session);
      const result = await session.as(
        { role: "authenticated", claims },
        "select count(*)::int as n from public.delivery_requests",
      );
      expect(result.sqlState).toBe(SQL_STATE.success);
      expect(result.rows[0]?.n).toBe(0);
    }));
});

describe("staff", () => {
  it("can read every request, including ones inserted by anonymous customers", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      await session.insertRequest(ANONYMOUS, { ...VALID_REQUEST, customerName: "DB TEST anonymous" });
      await session.insertRequest(ORDINARY_USER, { ...VALID_REQUEST, customerName: "DB TEST signed in" });

      const result = await session.as(
        STAFF_USER,
        "select customer_name, phone, outcome from public.delivery_requests order by customer_name",
      );
      expect(result.sqlState).toBe(SQL_STATE.success);
      expect(result.rows).toStrictEqual([
        { customer_name: "DB TEST anonymous", phone: TEST_PHONE, outcome: "eligible" },
        { customer_name: "DB TEST other customer one", phone: "+13525550101", outcome: "eligible" },
        { customer_name: "DB TEST other customer two", phone: "+13525550102", outcome: "custom_quote" },
        { customer_name: "DB TEST signed in", phone: TEST_PHONE, outcome: "eligible" },
      ]);
    }));

  it("can insert, and read the row back with RETURNING", () =>
    run(async (session) => {
      const result = await session.as(
        STAFF_USER,
        `insert into public.delivery_requests (${INSERT_COLUMNS}) values (${INSERT_VALUES}) returning outcome, additional_bales`,
      );
      expect(result.sqlState).toBe(SQL_STATE.success);
      expect(result.rows).toStrictEqual([{ outcome: "below_minimum", additional_bales: 35 }]);
    }));

  it.each(PROTECTED_COLUMNS)("cannot supply %s either", (column, forgedValue) =>
    run(async (session) => {
      const result = await session.as(
        STAFF_USER,
        `insert into public.delivery_requests (${INSERT_COLUMNS}, ${column}) values (${INSERT_VALUES}, ${forgedValue})`,
      );
      expect(result.sqlState).toBe(SQL_STATE.insufficientPrivilege);
    }));

  it("cannot update, delete or truncate", () =>
    run(async (session) => {
      await seedOtherCustomers(session);
      for (const statement of [
        "update public.delivery_requests set bale_count = 1",
        "update public.delivery_requests set outcome = 'eligible'",
        "delete from public.delivery_requests",
        "truncate public.delivery_requests",
      ]) {
        const result = await session.as(STAFF_USER, statement);
        expect(result.sqlState, statement).toBe(SQL_STATE.insufficientPrivilege);
      }
      const rows = await session.asOwner("select count(*)::int as n from public.delivery_requests");
      expect(rows[0]?.n).toBe(2);
    }));
});

describe("privilege matrix", () => {
  const INPUT_COLUMNS = ["customer_name", "phone", "zip_code", "bale_type", "bale_count"];
  const DERIVED_COLUMNS = [
    "id", "created_at", "outcome", "distance_miles", "zone",
    "delivery_fee_cents", "minimum_bales", "additional_bales",
  ];

  it("the table has exactly the thirteen expected columns", async () => {
    const { rows } = await database.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'delivery_requests' order by ordinal_position`,
    );
    expect(rows.map((row) => row.column_name).sort()).toStrictEqual(
      [...INPUT_COLUMNS, ...DERIVED_COLUMNS].sort(),
    );
  });

  it.each([
    ["anon", { SELECT: false, INSERT: false, UPDATE: false, DELETE: false, TRUNCATE: false, REFERENCES: false, TRIGGER: false }],
    ["authenticated", { SELECT: true, INSERT: false, UPDATE: false, DELETE: false, TRUNCATE: false, REFERENCES: false, TRIGGER: false }],
  ] as const)("%s table-level privileges", async (role, expected) => {
    const actual: Record<string, boolean> = {};
    for (const privilege of Object.keys(expected)) {
      const { rows } = await database.query<{ allowed: boolean }>(
        "select has_table_privilege($1, 'public.delivery_requests', $2) as allowed",
        [role, privilege],
      );
      actual[privilege] = rows[0]!.allowed;
    }
    // INSERT is false at table level on purpose: it is granted per column.
    expect(actual).toStrictEqual(expected);
  });

  it.each(["anon", "authenticated"])("%s may INSERT into the five customer columns only", async (role) => {
    const { rows } = await database.query<{ column_name: string; can_insert: boolean; can_update: boolean }>(
      `select attname::text as column_name,
              has_column_privilege($1, attrelid, attname, 'INSERT') as can_insert,
              has_column_privilege($1, attrelid, attname, 'UPDATE') as can_update
       from pg_attribute
       where attrelid = 'public.delivery_requests'::regclass and attnum > 0 and not attisdropped`,
      [role],
    );
    const insertable = rows.filter((row) => row.can_insert).map((row) => row.column_name).sort();
    expect(insertable).toStrictEqual([...INPUT_COLUMNS].sort());
    expect(rows.filter((row) => row.can_update)).toStrictEqual([]);
  });

  it("PUBLIC holds no table or column privilege", async () => {
    const { rows } = await database.query<{ table_level: number; column_level: number }>(
      `select
         (select count(*)::int from pg_class c, aclexplode(c.relacl) a
          where c.oid = 'public.delivery_requests'::regclass and a.grantee = 0) as table_level,
         (select count(*)::int from pg_attribute att, aclexplode(att.attacl) a
          where att.attrelid = 'public.delivery_requests'::regclass and a.grantee = 0) as column_level`,
    );
    expect(rows[0]).toStrictEqual({ table_level: 0, column_level: 0 });
  });

  it("there are exactly two policies: public insert and staff select", async () => {
    const { rows } = await database.query<{ policyname: string; cmd: string; roles: string[]; permissive: string }>(
      `select policyname, cmd, roles::text[] as roles, permissive
       from pg_policies where schemaname = 'public' and tablename = 'delivery_requests' order by cmd`,
    );
    expect(rows).toStrictEqual([
      { policyname: "Customers can submit delivery requests", cmd: "INSERT", roles: ["anon", "authenticated"], permissive: "PERMISSIVE" },
      { policyname: "Staff can read delivery requests", cmd: "SELECT", roles: ["authenticated"], permissive: "PERMISSIVE" },
    ]);
  });

  it("row level security is enabled", async () => {
    const { rows } = await database.query<{ enabled: boolean }>(
      "select relrowsecurity as enabled from pg_class where oid = 'public.delivery_requests'::regclass",
    );
    expect(rows[0]?.enabled).toBe(true);
  });
});
