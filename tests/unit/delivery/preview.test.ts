import { describe, expect, it } from "vitest";
import { getDeliveryPreview } from "@/lib/delivery/preview";

// The preview takes the three raw form strings that affect delivery and either
// waits for usable input or returns the rules-engine result. Expected values
// are hand-written from the brief.

const fields = (zipCode: string, baleType: string, baleCount: string) => ({
  zipCode,
  baleType,
  baleCount,
});

describe("getDeliveryPreview: results", () => {
  it("Zone 1 eligible request", () => {
    expect(getDeliveryPreview(fields("32696", "3-string", "10"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "32696", baleType: "3-string", baleCount: 10 },
      result: { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 },
      message: "Zone 1 delivery fee: $40.",
    });
  });

  it("Zone 1 below-minimum request", () => {
    expect(getDeliveryPreview(fields("32621", "2-string", "12"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "32621", baleType: "2-string", baleCount: 12 },
      result: { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 3 },
      message: "Zone 1 delivery ($40) needs at least 15 two-string bales. Add 3 more bales to qualify.",
    });
  });

  it("Zone 2 eligible request", () => {
    expect(getDeliveryPreview(fields("34470", "2-string", "40"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "34470", baleType: "2-string", baleCount: 40 },
      result: { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 },
      message: "Zone 2 delivery fee: $55.",
    });
  });

  it("Zone 2 below-minimum request", () => {
    expect(getDeliveryPreview(fields("32669", "3-string", "24"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "32669", baleType: "3-string", baleCount: 24 },
      result: { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 1 },
      message: "Zone 2 delivery ($55) needs at least 25 three-string bales. Add 1 more bale to qualify.",
    });
  });

  it("custom quote", () => {
    expect(getDeliveryPreview(fields("32601", "3-string", "5"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "32601", baleType: "3-string", baleCount: 5 },
      result: { outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null },
      message: "Call for a custom quote: (352) 528-1255",
    });
  });

  it("unsupported ZIP", () => {
    expect(getDeliveryPreview(fields("00501", "2-string", "20"))).toStrictEqual({
      status: "ready",
      input: { zipCode: "00501", baleType: "2-string", baleCount: 20 },
      result: { outcome: "unsupported_zip", distanceMiles: null, zone: null, deliveryFeeCents: null, minimumBales: null, additionalBales: null },
      message: "We don't have a delivery distance for ZIP 00501. Call for a quote: (352) 528-1255",
    });
  });

  it("accepts the largest bale count", () => {
    const preview = getDeliveryPreview(fields("32696", "3-string", "2147483647"));
    expect(preview.status).toBe("ready");
  });
});

describe("getDeliveryPreview: waits instead of calling the rules", () => {
  it("empty fields", () => {
    expect(getDeliveryPreview(fields("", "", ""))).toStrictEqual({
      status: "waiting",
      needs: ["zipCode", "baleType", "baleCount"],
    });
  });

  it.each([
    ["only ZIP entered", fields("32696", "", ""), ["baleType", "baleCount"]],
    ["only bale type chosen", fields("", "3-string", ""), ["zipCode", "baleCount"]],
    ["only bale count entered", fields("", "", "10"), ["zipCode", "baleType"]],
    ["bale type missing", fields("32696", "", "10"), ["baleType"]],
  ])("%s", (_label, input, needs) => {
    expect(getDeliveryPreview(input)).toStrictEqual({ status: "waiting", needs });
  });

  it.each([
    ["partly typed ZIP", "326"],
    ["six digits", "326960"],
    ["letters", "32A96"],
    ["ZIP+4", "32696-1234"],
    ["surrounding space", " 32696"],
    ["full-width digits", "３２６９６"],
  ])("invalid ZIP format: %s", (_label, zipCode) => {
    expect(getDeliveryPreview(fields(zipCode, "3-string", "10"))).toStrictEqual({
      status: "waiting",
      needs: ["zipCode"],
    });
  });

  it.each([
    ["zero", "0"],
    ["negative", "-5"],
    ["decimal", "9.5"],
    ["scientific notation", "1e3"],
    ["words", "ten"],
    ["thousands separator", "1,000"],
    ["whitespace", " 10"],
    ["one above the integer maximum", "2147483648"],
    ["very long digit string", "99999999999999999999"],
  ])("invalid quantity: %s", (_label, baleCount) => {
    expect(getDeliveryPreview(fields("32696", "3-string", baleCount))).toStrictEqual({
      status: "waiting",
      needs: ["baleCount"],
    });
  });

  it.each(["4-string", "3 string", "3", "3-String"])("invalid bale type %j", (baleType) => {
    expect(getDeliveryPreview(fields("32696", baleType, "10"))).toStrictEqual({
      status: "waiting",
      needs: ["baleType"],
    });
  });

  it("never throws, whatever is typed", () => {
    const odd = ["", " ", "0", "-1", "abc", "1e309", "\u0000", "__proto__", "9".repeat(500)];
    for (const zipCode of odd) {
      for (const baleType of [...odd, "2-string", "3-string"]) {
        for (const baleCount of odd) {
          expect(() => getDeliveryPreview(fields(zipCode, baleType, baleCount))).not.toThrow();
        }
      }
    }
  });
});

describe("getDeliveryPreview: reacts to each field", () => {
  it("switching bale type changes the result", () => {
    // 12 bales in Zone 1: enough for three-string (10), not for two-string (15).
    const three = getDeliveryPreview(fields("32696", "3-string", "12"));
    const two = getDeliveryPreview(fields("32696", "2-string", "12"));
    expect(three).toMatchObject({ status: "ready", result: { outcome: "eligible", minimumBales: 10, additionalBales: 0 } });
    expect(two).toMatchObject({ status: "ready", result: { outcome: "below_minimum", minimumBales: 15, additionalBales: 3 } });
  });

  it("changing the quantity changes the result", () => {
    const before = getDeliveryPreview(fields("34470", "3-string", "24"));
    const after = getDeliveryPreview(fields("34470", "3-string", "25"));
    expect(before).toMatchObject({ status: "ready", result: { outcome: "below_minimum", additionalBales: 1 } });
    expect(after).toMatchObject({ status: "ready", result: { outcome: "eligible", additionalBales: 0 } });
  });

  it("changing the ZIP changes the result", () => {
    // The same 10 three-string bales across all three distance bands and an unlisted ZIP.
    expect(getDeliveryPreview(fields("32621", "3-string", "10"))).toMatchObject({
      status: "ready", result: { outcome: "eligible", zone: "zone_1", deliveryFeeCents: 4000 },
    });
    expect(getDeliveryPreview(fields("32669", "3-string", "10"))).toMatchObject({
      status: "ready", result: { outcome: "below_minimum", zone: "zone_2", deliveryFeeCents: 5500, additionalBales: 15 },
    });
    expect(getDeliveryPreview(fields("32601", "3-string", "10"))).toMatchObject({
      status: "ready", result: { outcome: "custom_quote", zone: "custom" },
    });
    expect(getDeliveryPreview(fields("99999", "3-string", "10"))).toMatchObject({
      status: "ready", result: { outcome: "unsupported_zip" },
    });
  });

  it("clearing a field returns to waiting", () => {
    expect(getDeliveryPreview(fields("32696", "3-string", "10")).status).toBe("ready");
    expect(getDeliveryPreview(fields("32696", "3-string", ""))).toStrictEqual({
      status: "waiting",
      needs: ["baleCount"],
    });
  });
});
