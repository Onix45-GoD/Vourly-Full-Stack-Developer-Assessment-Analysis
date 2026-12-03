import { describe, expect, it } from "vitest";
import {
  saveDeliveryRequest,
  toDeliveryRequestRow,
  type DeliveryRequestsClient,
} from "@/lib/delivery-requests/store";
import type { CustomerInput } from "@/lib/validation/types";

const INPUT: CustomerInput = {
  customerName: "Jordan Example",
  phone: "+13525550123",
  zipCode: "32696",
  baleType: "3-string",
  baleCount: 10,
};

/**
 * A fake database client. It records every call, and it exposes `select` on
 * the insert result the way the real client does, so a test can prove that the
 * code never asks for the row back.
 */
function fakeClient(response: { error: { code?: string | null; message?: string } | null }) {
  const log: { tables: string[]; rows: unknown[]; selectCalls: number } = {
    tables: [],
    rows: [],
    selectCalls: 0,
  };
  const client = {
    from(table: string) {
      log.tables.push(table);
      return {
        insert(row: unknown) {
          log.rows.push(row);
          const pending = Promise.resolve(response);
          return Object.assign(pending, {
            select() {
              log.selectCalls += 1;
              return pending;
            },
          });
        },
      };
    },
  };
  return { client: client as DeliveryRequestsClient, log };
}

describe("toDeliveryRequestRow", () => {
  it("maps the request onto exactly the five customer columns", () => {
    expect(toDeliveryRequestRow(INPUT)).toEqual({
      customer_name: "Jordan Example",
      phone: "+13525550123",
      zip_code: "32696",
      bale_type: "3-string",
      bale_count: 10,
    });
  });

  it("names no calculated or server-set column", () => {
    const columns = Object.keys(toDeliveryRequestRow(INPUT));
    for (const forbidden of [
      "id", "created_at", "outcome", "distance_miles", "zone",
      "delivery_fee_cents", "minimum_bales", "additional_bales",
    ]) {
      expect(columns).not.toContain(forbidden);
    }
    expect(columns).toHaveLength(5);
  });

  it("drops anything extra that reaches it at run time", () => {
    const tainted = { ...INPUT, outcome: "eligible", deliveryFeeCents: 0 } as CustomerInput;
    expect(Object.keys(toDeliveryRequestRow(tainted)).sort()).toEqual(
      ["bale_count", "bale_type", "customer_name", "phone", "zip_code"],
    );
  });
});

describe("saveDeliveryRequest", () => {
  it("inserts one row into delivery_requests", async () => {
    const { client, log } = fakeClient({ error: null });
    const result = await saveDeliveryRequest(client, INPUT);
    expect(result).toEqual({ ok: true });
    expect(log.tables).toEqual(["delivery_requests"]);
    expect(log.rows).toEqual([toDeliveryRequestRow(INPUT)]);
  });

  it("never asks for the inserted row back", async () => {
    const { client, log } = fakeClient({ error: null });
    await saveDeliveryRequest(client, INPUT);
    expect(log.selectCalls).toBe(0);
  });

  it.each([
    ["a check constraint", "23514", "rejected_by_database"],
    ["a not-null constraint", "23502", "rejected_by_database"],
    ["a permission error", "42501", "permission_denied"],
    ["a missing table", "PGRST205", "unavailable"],
  ])("reports %s as a failure with its code", async (_label, code, reason) => {
    const { client } = fakeClient({ error: { code, message: "details that may contain customer data" } });
    expect(await saveDeliveryRequest(client, INPUT)).toEqual({ ok: false, reason, code });
  });

  it("does not pass the database error message on", async () => {
    const { client } = fakeClient({
      error: { code: "23514", message: 'Failing row contains (Jordan Example, +13525550123)' },
    });
    const result = await saveDeliveryRequest(client, INPUT);
    expect(JSON.stringify(result)).not.toMatch(/Jordan|5550123|Failing row/);
  });

  it("reports an error without a code as unavailable", async () => {
    const { client } = fakeClient({ error: { message: "fetch failed" } });
    expect(await saveDeliveryRequest(client, INPUT)).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reports a thrown error as unavailable instead of throwing", async () => {
    const client: DeliveryRequestsClient = {
      from() {
        throw new Error("network down");
      },
    };
    expect(await saveDeliveryRequest(client, INPUT)).toEqual({ ok: false, reason: "unavailable" });
  });
});
