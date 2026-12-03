import { describe, expect, it } from "vitest";
import {
  SAVE_FAILED_MESSAGE,
  readSubmittedFields,
  submitDeliveryRequest,
} from "@/lib/delivery-requests/submit";
import type { SaveResult } from "@/lib/delivery-requests/types";
import type { CustomerInput } from "@/lib/validation/types";

// Expected values are literals from the assessment brief. None is produced by
// calling the rules engine.

const VALID = {
  customerName: "  Jordan Example ",
  phone: "(352) 555-0123",
  zipCode: "32696",
  baleType: "3-string",
  baleCount: "10",
};

/** A stand-in for the database that records what it was asked to store. */
function recordingSave(result: SaveResult = { ok: true }) {
  const calls: CustomerInput[] = [];
  const save = async (input: CustomerInput) => {
    calls.push(input);
    return result;
  };
  return { save, calls };
}

describe("submitDeliveryRequest: valid requests", () => {
  it("stores the five normalised customer values, once", async () => {
    const { save, calls } = recordingSave();
    await submitDeliveryRequest(VALID, save);
    expect(calls).toEqual([
      {
        customerName: "Jordan Example",
        phone: "+13525550123",
        zipCode: "32696",
        baleType: "3-string",
        baleCount: 10,
      },
    ]);
  });

  it("passes nothing calculated to the database", async () => {
    const { save, calls } = recordingSave();
    await submitDeliveryRequest(VALID, save);
    expect(Object.keys(calls[0]).sort()).toEqual(
      ["baleCount", "baleType", "customerName", "phone", "zipCode"],
    );
  });

  it.each([
    ["eligible in Zone 1", "32696", "3-string", "10",
      { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 },
      "Zone 1 delivery fee: $40."],
    ["eligible at the 25.0 mile boundary", "32621", "2-string", "15",
      { outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0 },
      "Zone 1 delivery fee: $40."],
    ["eligible in Zone 2 at 25.1 miles", "32669", "3-string", "25",
      { outcome: "eligible", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0 },
      "Zone 2 delivery fee: $55."],
    ["below the Zone 1 minimum", "32696", "3-string", "7",
      { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 3 },
      "Zone 1 delivery ($40) needs at least 10 three-string bales. Add 3 more bales to qualify."],
    ["below the Zone 2 minimum at 40.0 miles", "34470", "2-string", "39",
      { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 1 },
      "Zone 2 delivery ($55) needs at least 40 two-string bales. Add 1 more bale to qualify."],
    ["custom quote at 40.1 miles", "32601", "3-string", "25",
      { outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null },
      "Call for a custom quote: (352) 528-1255"],
    ["ZIP not in the list", "00501", "3-string", "10",
      { outcome: "unsupported_zip", distanceMiles: null, zone: null, deliveryFeeCents: null, minimumBales: null, additionalBales: null },
      "We don't have a delivery distance for ZIP 00501. Call for a quote: (352) 528-1255"],
  ])("saves a request that is %s and reports the result", async (_label, zipCode, baleType, baleCount, result, message) => {
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest({ ...VALID, zipCode, baleType, baleCount }, save);
    expect(calls).toHaveLength(1);
    expect(state).toEqual({
      status: "saved",
      input: { zipCode, baleType, baleCount: Number(baleCount) },
      result,
      message,
    });
  });

  it("does not send the customer's name or phone number back to the browser", async () => {
    const { save } = recordingSave();
    const state = await submitDeliveryRequest(VALID, save);
    const serialised = JSON.stringify(state);
    expect(serialised).not.toContain("Jordan");
    expect(serialised).not.toContain("5550123");
  });

  it("never describes a saved request as confirmed", async () => {
    const { save } = recordingSave();
    const state = await submitDeliveryRequest(VALID, save);
    expect(JSON.stringify(state)).not.toMatch(/confirmed|scheduled|booked/i);
  });
});

describe("submitDeliveryRequest: invalid requests are never stored", () => {
  it.each([
    ["a missing name", { ...VALID, customerName: "" }, "customerName", "Enter your name."],
    ["a non-US phone number", { ...VALID, phone: "+44 20 7946 0958" }, "phone", "Enter a valid US phone number, for example (352) 555-0123."],
    ["a four-digit ZIP", { ...VALID, zipCode: "3269" }, "zipCode", "ZIP code must be exactly 5 digits."],
    ["an unknown bale type", { ...VALID, baleType: "4-string" }, "baleType", "Choose 2-string or 3-string bales."],
    ["zero bales", { ...VALID, baleCount: "0" }, "baleCount", "Number of bales must be between 1 and 2,147,483,647."],
    ["a fractional bale count", { ...VALID, baleCount: "1.5" }, "baleCount", "Number of bales must be a whole number, using digits only."],
  ])("rejects %s with a message for that field", async (_label, raw, field, message) => {
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest(raw, save);
    expect(calls).toHaveLength(0);
    expect(state).toEqual({ status: "invalid", fieldErrors: { [field]: message } });
  });

  it("reports every invalid field at once", async () => {
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest({}, save);
    expect(calls).toHaveLength(0);
    expect(state.status).toBe("invalid");
    if (state.status !== "invalid") return;
    expect(Object.keys(state.fieldErrors).sort()).toEqual(
      ["baleCount", "baleType", "customerName", "phone", "zipCode"],
    );
  });

  it.each([
    ["outcome", "eligible"],
    ["deliveryFeeCents", "0"],
    ["delivery_fee_cents", "0"],
    ["id", "00000000-0000-4000-8000-000000000001"],
  ])("refuses a request that also carries a forged %s", async (name, value) => {
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest({ ...VALID, [name]: value }, save);
    expect(calls).toHaveLength(0);
    expect(state).toEqual({
      status: "invalid",
      fieldErrors: {},
      formError: "This request contains fields that are not accepted.",
    });
  });

  it.each([[null], [undefined], ["text"], [[VALID]]])(
    "refuses a request that is not an object (%j)",
    async (raw) => {
      const { save, calls } = recordingSave();
      const state = await submitDeliveryRequest(raw, save);
      expect(calls).toHaveLength(0);
      expect(state).toEqual({
        status: "invalid",
        fieldErrors: {},
        formError: "This request could not be read.",
      });
    },
  );
});

describe("submitDeliveryRequest: when the request cannot be stored", () => {
  it.each([
    ["the database refuses the row", { ok: false, reason: "rejected_by_database", code: "23514" }],
    ["permission is denied", { ok: false, reason: "permission_denied", code: "42501" }],
    ["the database is unreachable", { ok: false, reason: "unavailable" }],
    ["the app is not configured", { ok: false, reason: "not_configured" }],
  ] as const)("says so plainly when %s", async (_label, failure) => {
    const { save } = recordingSave(failure);
    const state = await submitDeliveryRequest(VALID, save);
    expect(state).toEqual({ status: "error", message: SAVE_FAILED_MESSAGE });
  });

  it("treats a thrown error the same way and does not leak it", async () => {
    const state = await submitDeliveryRequest(VALID, async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.1:5432 password=hunter2");
    });
    expect(state).toEqual({ status: "error", message: SAVE_FAILED_MESSAGE });
    expect(JSON.stringify(state)).not.toMatch(/ECONNREFUSED|hunter2/);
  });

  it("tells the customer nothing was saved and how to reach the store", () => {
    expect(SAVE_FAILED_MESSAGE).toBe(
      "We could not send your request. Nothing was saved. Please try again, or call us at (352) 528-1255.",
    );
  });

  it("never reports success when the save failed", async () => {
    const { save } = recordingSave({ ok: false, reason: "unavailable" });
    const state = await submitDeliveryRequest(VALID, save);
    expect(state.status).not.toBe("saved");
  });
});

describe("readSubmittedFields", () => {
  function form(entries: [string, string | Blob][]): FormData {
    const formData = new FormData();
    for (const [name, value] of entries) formData.append(name, value);
    return formData;
  }

  it("reads the five fields as strings", () => {
    expect(readSubmittedFields(form(Object.entries(VALID)))).toEqual(VALID);
  });

  it("drops the entries React adds to a form post", () => {
    const fields = readSubmittedFields(
      form([...Object.entries(VALID), ["$ACTION_ID_abc", ""], ["$ACTION_REF_1", ""], ["$ACTION_KEY", "k"]]),
    );
    expect(fields).toEqual(VALID);
  });

  it("keeps any other extra field, so the validator can refuse it", async () => {
    const fields = readSubmittedFields(form([...Object.entries(VALID), ["outcome", "eligible"]]));
    expect(fields).toHaveProperty("outcome", "eligible");
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest(fields, save);
    expect(state.status).toBe("invalid");
    expect(calls).toHaveLength(0);
  });

  it("turns a field sent twice into an array, which is then rejected", async () => {
    const fields = readSubmittedFields(form([...Object.entries(VALID), ["zipCode", "32601"]]));
    expect(fields.zipCode).toEqual(["32696", "32601"]);
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest(fields, save);
    expect(state).toEqual({
      status: "invalid",
      fieldErrors: { zipCode: "ZIP code must be exactly 5 digits." },
    });
    expect(calls).toHaveLength(0);
  });

  it("leaves an uploaded file as a file, which is then rejected", async () => {
    const entries: [string, string | Blob][] = Object.entries(VALID).filter(([name]) => name !== "customerName");
    entries.push(["customerName", new Blob(["x"], { type: "text/plain" })]);
    const fields = readSubmittedFields(form(entries));
    expect(typeof fields.customerName).toBe("object");
    const { save, calls } = recordingSave();
    const state = await submitDeliveryRequest(fields, save);
    expect(state).toEqual({
      status: "invalid",
      fieldErrors: { customerName: "Enter a valid name." },
    });
    expect(calls).toHaveLength(0);
  });

  it("returns an empty object for an empty form", () => {
    expect(readSubmittedFields(new FormData())).toEqual({});
  });
});
