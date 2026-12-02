import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { evaluateDelivery } from "@/lib/delivery/rules";
import { BALE_TYPES, type DeliveryResult } from "@/lib/delivery/types";
import { SUPPORTED_ZIP_CODES } from "@/lib/delivery/zip-distances";
import { validateCustomerInput } from "@/lib/validation/customer-input";
import {
  ANONYMOUS,
  SQL_STATE,
  STAFF_USER,
  type Session,
  createTestDatabase,
  inRolledBackTransaction,
} from "./support/test-database";

// The delivery rules exist twice: in TypeScript (what the customer is shown)
// and in the SQL trigger (what is stored). These tests insert through the
// public path, as an anonymous customer, read back as staff, and compare the
// stored values with the TypeScript engine's answer for the same input.
//
// This is a consistency check between two implementations. Whether each one is
// correct is established separately, with hand-written expected values, in
// tests/unit/delivery and in the SQL smoke test.

let database: PGlite;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

const UNLISTED_ZIP_CODES = ["00501", "00000", "99999", "32697", "32600", "34471"];
const QUANTITIES = [
  1, 2, 9, 10, 11, 14, 15, 16, 24, 25, 26, 39, 40, 41, 100, 1000, 2147483646, 2147483647,
];

interface StoredRow {
  customer_name: string;
  outcome: string;
  distance_miles: string | null;
  zone: string | null;
  delivery_fee_cents: number | null;
  minimum_bales: number | null;
  additional_bales: number | null;
}

/** Converts a stored row (snake_case, numeric as text) to the TypeScript result shape. */
function toDeliveryResult(row: StoredRow): DeliveryResult {
  return {
    outcome: row.outcome,
    distanceMiles: row.distance_miles === null ? null : Number(row.distance_miles),
    zone: row.zone,
    deliveryFeeCents: row.delivery_fee_cents,
    minimumBales: row.minimum_bales,
    additionalBales: row.additional_bales,
  } as DeliveryResult;
}

describe("SQL trigger agrees with evaluateDelivery()", () => {
  it("the fixtures under test are the five supported ZIP codes", () => {
    expect([...SUPPORTED_ZIP_CODES].sort()).toStrictEqual(["32601", "32621", "32669", "32696", "34470"]);
  });

  it.each([...SUPPORTED_ZIP_CODES, ...UNLISTED_ZIP_CODES])("ZIP %s, both bale types, 18 quantities", (zipCode) =>
    inRolledBackTransaction(database, async (session: Session) => {
      const expected = new Map<string, DeliveryResult>();

      for (const baleType of BALE_TYPES) {
        for (const baleCount of QUANTITIES) {
          const key = `PARITY ${zipCode} ${baleType} ${baleCount}`;
          expected.set(key, evaluateDelivery({ zipCode, baleType, baleCount }));
          const insert = await session.insertRequest(ANONYMOUS, {
            customerName: key,
            zipCode,
            baleType,
            baleCount,
          });
          expect(insert.sqlState, key).toBe(SQL_STATE.success);
        }
      }

      const read = await session.as(
        STAFF_USER,
        `select customer_name, outcome, distance_miles::text as distance_miles, zone,
                delivery_fee_cents, minimum_bales, additional_bales
         from public.delivery_requests`,
      );
      expect(read.sqlState).toBe(SQL_STATE.success);
      expect(read.rows).toHaveLength(BALE_TYPES.length * QUANTITIES.length);

      for (const row of read.rows as unknown as StoredRow[]) {
        expect(toDeliveryResult(row), row.customer_name).toStrictEqual(expected.get(row.customer_name));
      }
    }));
});

describe("database constraints agree with validateCustomerInput()", () => {
  const insertValidated = async (session: Session, raw: Record<string, unknown>) => {
    const validated = validateCustomerInput(raw);
    if (!validated.success) throw new Error(`test input was not valid: ${JSON.stringify(validated.fieldErrors)}`);
    return session.insertRequest(ANONYMOUS, validated.data);
  };

  const base = { phone: "(352) 555-0100", zipCode: "32696", baleType: "3-string", baleCount: "10" };

  it.each([
    ["ordinary name", "Johnrie Ellaga"],
    ["name that needed trimming", "  O'Brien  "],
    ["hyphens and apostrophes", "Mary-Jane O'Neil-Smith"],
    ["accented letters", "José Álvarez"],
    ["Vietnamese", "Nguyễn Thị Minh"],
    ["Chinese", "李小龙"],
    ["Arabic", "محمد علي"],
    ["exactly 100 characters", "a".repeat(100)],
    ["100 four-byte characters", "\u{1F33E}".repeat(100)],
    ["no-break space inside", "A B"],
  ])("everything the validator accepts is accepted by the database: %s", (_label, customerName) =>
    inRolledBackTransaction(database, async (session) => {
      const result = await insertValidated(session, { ...base, customerName });
      expect(result.sqlState).toBe(SQL_STATE.success);
    }));

  it.each([
    ["(352) 555-0100", "+13525550100"],
    ["352-555-0100", "+13525550100"],
    ["+1 352 555 0100", "+13525550100"],
    ["1 (415) 555-2671", "+14155552671"],
  ])("a phone normalised by the validator from %j is stored as %s", (phone, stored) =>
    inRolledBackTransaction(database, async (session) => {
      const result = await insertValidated(session, { ...base, customerName: "DB TEST phone", phone });
      expect(result.sqlState).toBe(SQL_STATE.success);
      const rows = await session.asOwner("select phone from public.delivery_requests");
      expect(rows).toStrictEqual([{ phone: stored }]);
    }));

  it.each(["00501", "00000", "99999"])("ZIP %s keeps its leading zeros", (zipCode) =>
    inRolledBackTransaction(database, async (session) => {
      const result = await insertValidated(session, { ...base, customerName: "DB TEST zip", zipCode });
      expect(result.sqlState).toBe(SQL_STATE.success);
      const rows = await session.asOwner("select zip_code, outcome from public.delivery_requests");
      expect(rows).toStrictEqual([{ zip_code: zipCode, outcome: "unsupported_zip" }]);
    }));

  // Values the validator rejects, sent straight to the database as a direct
  // API caller would. The database must reject them on its own.
  it.each<[string, { customerName: string; phone?: string; zipCode: string; baleType: string; baleCount: number }]>([
    ["name with a trailing space", { customerName: "DB TEST ", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["name with a leading no-break space", { customerName: " DB TEST", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["name with a line break", { customerName: "DB\nTEST", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["empty name", { customerName: "", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["101-character name", { customerName: "a".repeat(101), zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["national-format phone", { customerName: "DB TEST", phone: "(352) 555-0100", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["UK phone", { customerName: "DB TEST", phone: "+442079460958", zipCode: "32696", baleType: "3-string", baleCount: 10 }],
    ["four-digit ZIP", { customerName: "DB TEST", zipCode: "3269", baleType: "3-string", baleCount: 10 }],
    ["ZIP+4", { customerName: "DB TEST", zipCode: "32696-1234", baleType: "3-string", baleCount: 10 }],
    ["bale type with a space", { customerName: "DB TEST", zipCode: "32696", baleType: "3 string", baleCount: 10 }],
    ["zero bales", { customerName: "DB TEST", zipCode: "32696", baleType: "3-string", baleCount: 0 }],
    ["negative bales", { customerName: "DB TEST", zipCode: "32696", baleType: "3-string", baleCount: -5 }],
  ])("the database rejects what the validator rejects: %s", (_label, request) =>
    inRolledBackTransaction(database, async (session) => {
      const result = await session.insertRequest(ANONYMOUS, request);
      expect(result.sqlState).toBe(SQL_STATE.checkViolation);
    }));

  it("the database rejects a bale count above the integer maximum", () =>
    inRolledBackTransaction(database, async (session) => {
      const result = await session.as(
        ANONYMOUS,
        `insert into public.delivery_requests (customer_name, phone, zip_code, bale_type, bale_count)
         values ('DB TEST overflow', '+13525550100', '32696', '3-string', 2147483648)`,
      );
      expect(result.sqlState).toBe(SQL_STATE.numericValueOutOfRange);
    }));

  // KNOWN GAP, recorded as a test so it cannot be forgotten. The database only
  // checks the shape of a phone number. A direct API caller can store a
  // well-formed +1 number that is not a US number, which the application's
  // libphonenumber-js check would refuse. It cannot affect any derived value.
  it("known gap: the database accepts a well-formed Canadian +1 number that the validator rejects", () =>
    inRolledBackTransaction(database, async (session) => {
      const canadian = "+14165550123";
      const viaValidator = validateCustomerInput({ ...base, customerName: "DB TEST", phone: canadian });
      expect(viaValidator.success).toBe(false);

      const direct = await session.insertRequest(ANONYMOUS, {
        customerName: "DB TEST direct caller",
        phone: canadian,
        zipCode: "32696",
        baleType: "3-string",
        baleCount: 10,
      });
      expect(direct.sqlState).toBe(SQL_STATE.success);
    }));
});
