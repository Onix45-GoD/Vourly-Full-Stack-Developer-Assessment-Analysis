import { describe, expect, it } from "vitest";
import {
  InvalidDeliveryInputError,
  MAX_BALE_COUNT,
  evaluateDelivery,
  zoneForDistance,
} from "@/lib/delivery/rules";
import type { BaleType, DeliveryResult } from "@/lib/delivery/types";

// Every expected value in this file is written out by hand from the brief.
// Nothing here is computed by calling the code under test.

const UNSUPPORTED: DeliveryResult = {
  outcome: "unsupported_zip",
  distanceMiles: null,
  zone: null,
  deliveryFeeCents: null,
  minimumBales: null,
  additionalBales: null,
};

describe("zoneForDistance", () => {
  it.each([
    [0, "zone_1"],
    [3.0, "zone_1"],
    [24.9, "zone_1"],
    [25.0, "zone_1"], // boundary is inclusive
    [25.01, "zone_2"],
    [25.1, "zone_2"],
    [39.9, "zone_2"],
    [40.0, "zone_2"], // boundary is inclusive
    [40.01, "custom"],
    [40.1, "custom"],
    [1000, "custom"],
  ] as const)("%s miles is %s", (distanceMiles, expectedZone) => {
    expect(zoneForDistance(distanceMiles)).toBe(expectedZone);
  });

  it.each([-0.1, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects the invalid distance %s",
    (distanceMiles) => {
      expect(() => zoneForDistance(distanceMiles)).toThrow(
        InvalidDeliveryInputError,
      );
    },
  );
});

describe("evaluateDelivery: order exactly at the minimum is eligible", () => {
  it.each<[string, BaleType, number, DeliveryResult]>([
    ["32696", "3-string", 10, { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 }],
    ["32696", "2-string", 15, { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0 }],
    ["32621", "3-string", 10, { outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 }],
    ["32621", "2-string", 15, { outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0 }],
    ["32669", "3-string", 25, { outcome: "eligible", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0 }],
    ["32669", "2-string", 40, { outcome: "eligible", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 }],
    ["34470", "3-string", 25, { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0 }],
    ["34470", "2-string", 40, { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 }],
  ])("ZIP %s, %s, %i bales", (zipCode, baleType, baleCount, expected) => {
    expect(evaluateDelivery({ zipCode, baleType, baleCount })).toStrictEqual(expected);
  });
});

describe("evaluateDelivery: one bale below the minimum", () => {
  it.each<[string, BaleType, number, DeliveryResult]>([
    ["32696", "3-string", 9, { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 1 }],
    ["32696", "2-string", 14, { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 1 }],
    ["32621", "3-string", 9, { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 1 }],
    ["32621", "2-string", 14, { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 1 }],
    ["32669", "3-string", 24, { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 1 }],
    ["32669", "2-string", 39, { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 1 }],
    ["34470", "3-string", 24, { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 1 }],
    ["34470", "2-string", 39, { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 1 }],
  ])("ZIP %s, %s, %i bales", (zipCode, baleType, baleCount, expected) => {
    expect(evaluateDelivery({ zipCode, baleType, baleCount })).toStrictEqual(expected);
  });
});

describe("evaluateDelivery: several bales below the minimum", () => {
  it.each<[string, BaleType, number, DeliveryResult]>([
    ["32696", "3-string", 1, { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 9 }],
    ["32696", "2-string", 5, { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 10 }],
    ["32621", "3-string", 3, { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 7 }],
    ["32621", "2-string", 1, { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 14 }],
    ["32669", "3-string", 1, { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 24 }],
    ["32669", "2-string", 20, { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 20 }],
    ["34470", "3-string", 12, { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 13 }],
    ["34470", "2-string", 1, { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 39 }],
  ])("ZIP %s, %s, %i bales", (zipCode, baleType, baleCount, expected) => {
    expect(evaluateDelivery({ zipCode, baleType, baleCount })).toStrictEqual(expected);
  });
});

describe("evaluateDelivery: the zone boundary changes the answer for the same order", () => {
  it("10 three-string bales qualify at 25.0 miles but need 15 more at 25.1 miles", () => {
    expect(evaluateDelivery({ zipCode: "32621", baleType: "3-string", baleCount: 10 })).toStrictEqual({
      outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0,
    });
    expect(evaluateDelivery({ zipCode: "32669", baleType: "3-string", baleCount: 10 })).toStrictEqual({
      outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 15,
    });
  });

  it("15 two-string bales qualify at 25.0 miles but need 25 more at 25.1 miles", () => {
    expect(evaluateDelivery({ zipCode: "32621", baleType: "2-string", baleCount: 15 })).toStrictEqual({
      outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0,
    });
    expect(evaluateDelivery({ zipCode: "32669", baleType: "2-string", baleCount: 15 })).toStrictEqual({
      outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 25,
    });
  });

  it("a Zone 2 order at 40.0 miles gets a fee, but the same order at 40.1 miles is a custom quote", () => {
    expect(evaluateDelivery({ zipCode: "34470", baleType: "3-string", baleCount: 25 })).toStrictEqual({
      outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0,
    });
    expect(evaluateDelivery({ zipCode: "32601", baleType: "3-string", baleCount: 25 })).toStrictEqual({
      outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null,
    });
  });
});

describe("evaluateDelivery: above the minimum is eligible with no additional bales", () => {
  it.each<[string, BaleType, number, DeliveryResult]>([
    ["32696", "3-string", 11, { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 }],
    ["32696", "2-string", 16, { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0 }],
    ["32621", "3-string", 100, { outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 }],
    ["32621", "2-string", 130, { outcome: "eligible", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 0 }],
    ["32669", "3-string", 26, { outcome: "eligible", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0 }],
    ["32669", "2-string", 41, { outcome: "eligible", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 }],
    ["34470", "3-string", 500, { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 0 }],
    ["34470", "2-string", 500, { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 }],
  ])("ZIP %s, %s, %i bales", (zipCode, baleType, baleCount, expected) => {
    expect(evaluateDelivery({ zipCode, baleType, baleCount })).toStrictEqual(expected);
  });
});

describe("evaluateDelivery: custom quote over 40.0 miles", () => {
  const CUSTOM: DeliveryResult = {
    outcome: "custom_quote",
    distanceMiles: 40.1,
    zone: "custom",
    deliveryFeeCents: null,
    minimumBales: null,
    additionalBales: null,
  };

  it.each<[BaleType, number]>([
    ["3-string", 1],
    ["2-string", 1],
    ["3-string", 9],
    ["2-string", 14],
    ["3-string", 25],
    ["2-string", 40],
    ["3-string", 1000],
    ["2-string", 1000],
  ])("ZIP 32601, %s, %i bales has no fee and no minimum", (baleType, baleCount) => {
    expect(evaluateDelivery({ zipCode: "32601", baleType, baleCount })).toStrictEqual(CUSTOM);
  });
});

describe("evaluateDelivery: unsupported ZIP", () => {
  it.each([
    "99999",
    "00000",
    "32697", // one away from a listed ZIP
    "32600",
    "",
    "3269",
    "32696 ", // exact match only; trimming is the validator's job
    "32696-1234",
    "constructor", // must not resolve through the object prototype
    "toString",
    "__proto__",
  ])("ZIP %j has no invented distance", (zipCode) => {
    expect(evaluateDelivery({ zipCode, baleType: "3-string", baleCount: 10 })).toStrictEqual(UNSUPPORTED);
    expect(evaluateDelivery({ zipCode, baleType: "2-string", baleCount: 1 })).toStrictEqual(UNSUPPORTED);
  });
});

describe("evaluateDelivery: invalid quantities are rejected, never evaluated", () => {
  const invalidCounts = [
    0,
    -1,
    -10,
    1.5,
    9.99,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    2_147_483_648, // one above the PostgreSQL integer maximum
  ];

  // Zone 1, custom-quote and unsupported ZIPs: none may skip the quantity check.
  it.each(["32696", "32601", "99999"])("for ZIP %s", (zipCode) => {
    for (const baleCount of invalidCounts) {
      expect(
        () => evaluateDelivery({ zipCode, baleType: "3-string", baleCount }),
        `bale count ${baleCount}`,
      ).toThrow(InvalidDeliveryInputError);
    }
  });
});

describe("evaluateDelivery: invalid bale types are rejected", () => {
  it.each(["4-string", "", "3-STRING", "three-string", "2 string", "23-string", null, undefined, 3])(
    "bale type %j",
    (baleType) => {
      for (const zipCode of ["32696", "32601", "99999"]) {
        expect(
          () => evaluateDelivery({ zipCode, baleType: baleType as BaleType, baleCount: 20 }),
          `ZIP ${zipCode}`,
        ).toThrow(InvalidDeliveryInputError);
      }
    },
  );
});

describe("evaluateDelivery: maximum supported quantity", () => {
  it("the maximum is the PostgreSQL integer maximum", () => {
    expect(MAX_BALE_COUNT).toBe(2147483647);
  });

  it("is eligible in Zone 1", () => {
    expect(evaluateDelivery({ zipCode: "32696", baleType: "3-string", baleCount: 2147483647 })).toStrictEqual({
      outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0,
    });
  });

  it("is eligible in Zone 2", () => {
    expect(evaluateDelivery({ zipCode: "34470", baleType: "2-string", baleCount: 2147483647 })).toStrictEqual({
      outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0,
    });
  });

  it("is a custom quote over 40.0 miles", () => {
    expect(evaluateDelivery({ zipCode: "32601", baleType: "2-string", baleCount: 2147483647 })).toStrictEqual({
      outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null,
    });
  });
});

describe("evaluateDelivery: purity", () => {
  it("does not modify its input and returns the same answer every time", () => {
    const input = Object.freeze({ zipCode: "32669", baleType: "2-string" as const, baleCount: 30 });
    const first = evaluateDelivery(input);
    const second = evaluateDelivery(input);

    expect(input).toStrictEqual({ zipCode: "32669", baleType: "2-string", baleCount: 30 });
    expect(first).toStrictEqual({
      outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 10,
    });
    expect(second).toStrictEqual(first);
  });
});
