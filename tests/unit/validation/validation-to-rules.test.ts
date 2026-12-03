import { describe, expect, it } from "vitest";
import { evaluateDelivery } from "@/lib/delivery/rules";
import { validateCustomerInput } from "@/lib/validation/customer-input";

// The intended flow: raw input -> validation -> evaluateDelivery().
// Expected delivery results are hand-written from the brief.

function evaluateRaw(raw: Record<string, unknown>) {
  const validated = validateCustomerInput(raw);
  if (!validated.success) return { stage: "validation" as const, validated };
  const { zipCode, baleType, baleCount } = validated.data;
  return {
    stage: "rules" as const,
    result: evaluateDelivery({ zipCode, baleType, baleCount }),
  };
}

const base = { customerName: "Test Customer", phone: "352-528-1255" };

describe("validated input flows into the delivery rules", () => {
  it("an eligible Zone 1 request", () => {
    expect(evaluateRaw({ ...base, zipCode: "32696", baleType: "3-string", baleCount: "10" })).toStrictEqual({
      stage: "rules",
      result: { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 },
    });
  });

  it("a below-minimum Zone 2 request", () => {
    expect(evaluateRaw({ ...base, zipCode: "34470", baleType: "2-string", baleCount: "15" })).toStrictEqual({
      stage: "rules",
      result: { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 25 },
    });
  });

  it("a custom-quote request", () => {
    expect(evaluateRaw({ ...base, zipCode: "32601", baleType: "2-string", baleCount: "1" })).toStrictEqual({
      stage: "rules",
      result: { outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null },
    });
  });

  it.each(["00501", "99999", "90210"])(
    "ZIP %s is valid input and reaches the rules as unsupported_zip",
    (zipCode) => {
      expect(evaluateRaw({ ...base, zipCode, baleType: "3-string", baleCount: "10" })).toStrictEqual({
        stage: "rules",
        result: { outcome: "unsupported_zip", distanceMiles: null, zone: null, deliveryFeeCents: null, minimumBales: null, additionalBales: null },
      });
    },
  );

  it("the largest accepted bale count is accepted by the rules too", () => {
    expect(evaluateRaw({ ...base, zipCode: "32696", baleType: "3-string", baleCount: "2147483647" })).toStrictEqual({
      stage: "rules",
      result: { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 },
    });
  });
});

describe("invalid input stops at validation and never reaches the rules", () => {
  it.each([
    ["malformed ZIP", { zipCode: "3269", baleType: "3-string", baleCount: "10" }],
    ["invalid bale type", { zipCode: "32696", baleType: "4-string", baleCount: "10" }],
    ["zero bales", { zipCode: "32696", baleType: "3-string", baleCount: "0" }],
    ["decimal bales", { zipCode: "32696", baleType: "3-string", baleCount: "9.5" }],
    ["overflowing bales", { zipCode: "32696", baleType: "3-string", baleCount: "2147483648" }],
  ])("%s", (_label, fields) => {
    expect(evaluateRaw({ ...base, ...fields }).stage).toBe("validation");
  });
});
