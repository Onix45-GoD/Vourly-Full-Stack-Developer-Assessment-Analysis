import { describe, expect, it } from "vitest";
import {
  BUSINESS_PHONE_DISPLAY,
  CUSTOM_QUOTE_MESSAGE,
  deliveryResultMessage,
} from "@/lib/delivery/messages";
import type { DeliveryRequestInput, DeliveryResult } from "@/lib/delivery/types";

// Messages are tested against hand-written results, not against evaluateDelivery,
// so a rules bug cannot hide a wording bug or the other way round.

function input(overrides: Partial<DeliveryRequestInput> = {}): DeliveryRequestInput {
  return { zipCode: "32696", baleType: "3-string", baleCount: 10, ...overrides };
}

describe("exact strings from the brief and the approved decisions", () => {
  it("uses the brief's phone number", () => {
    expect(BUSINESS_PHONE_DISPLAY).toBe("(352) 528-1255");
  });

  it("custom quote message matches the brief exactly", () => {
    expect(CUSTOM_QUOTE_MESSAGE).toBe("Call for a custom quote: (352) 528-1255");
  });
});

describe("deliveryResultMessage: eligible", () => {
  it.each<[DeliveryResult, string]>([
    [
      { outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0 },
      "Zone 1 delivery fee: $40.",
    ],
    [
      { outcome: "eligible", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 0 },
      "Zone 2 delivery fee: $55.",
    ],
  ])("shows the zone and fee", (result, expected) => {
    expect(deliveryResultMessage(input(), result)).toBe(expected);
  });

  it("never says the delivery is confirmed", () => {
    const message = deliveryResultMessage(input(), {
      outcome: "eligible", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 0,
    });
    expect(message).not.toMatch(/confirm|scheduled|booked|order placed/i);
  });
});

describe("deliveryResultMessage: below minimum", () => {
  it.each<[DeliveryRequestInput, DeliveryResult, string]>([
    [
      input({ baleType: "3-string", baleCount: 7 }),
      { outcome: "below_minimum", distanceMiles: 3.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 10, additionalBales: 3 },
      "Zone 1 delivery ($40) needs at least 10 three-string bales. Add 3 more bales to qualify.",
    ],
    [
      input({ baleType: "2-string", baleCount: 14 }),
      { outcome: "below_minimum", distanceMiles: 25.0, zone: "zone_1", deliveryFeeCents: 4000, minimumBales: 15, additionalBales: 1 },
      "Zone 1 delivery ($40) needs at least 15 two-string bales. Add 1 more bale to qualify.",
    ],
    [
      input({ zipCode: "32669", baleType: "3-string", baleCount: 10 }),
      { outcome: "below_minimum", distanceMiles: 25.1, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 25, additionalBales: 15 },
      "Zone 2 delivery ($55) needs at least 25 three-string bales. Add 15 more bales to qualify.",
    ],
    [
      input({ zipCode: "34470", baleType: "2-string", baleCount: 1 }),
      { outcome: "below_minimum", distanceMiles: 40.0, zone: "zone_2", deliveryFeeCents: 5500, minimumBales: 40, additionalBales: 39 },
      "Zone 2 delivery ($55) needs at least 40 two-string bales. Add 39 more bales to qualify.",
    ],
  ])("states the zone, fee, minimum and exact additional quantity", (request, result, expected) => {
    expect(deliveryResultMessage(request, result)).toBe(expected);
  });
});

describe("deliveryResultMessage: custom quote", () => {
  it("is exactly the brief's wording, with nothing added", () => {
    const message = deliveryResultMessage(input({ zipCode: "32601" }), {
      outcome: "custom_quote", distanceMiles: 40.1, zone: "custom", deliveryFeeCents: null, minimumBales: null, additionalBales: null,
    });
    expect(message).toBe("Call for a custom quote: (352) 528-1255");
  });
});

describe("deliveryResultMessage: unsupported ZIP", () => {
  const unsupported: DeliveryResult = {
    outcome: "unsupported_zip", distanceMiles: null, zone: null, deliveryFeeCents: null, minimumBales: null, additionalBales: null,
  };

  it.each([
    ["99999", "We don't have a delivery distance for ZIP 99999. Call for a quote: (352) 528-1255"],
    ["00501", "We don't have a delivery distance for ZIP 00501. Call for a quote: (352) 528-1255"],
  ])("ZIP %s uses the approved wording", (zipCode, expected) => {
    expect(deliveryResultMessage(input({ zipCode }), unsupported)).toBe(expected);
  });

  it("mentions no distance, zone or fee", () => {
    const message = deliveryResultMessage(input({ zipCode: "99999" }), unsupported);
    expect(message).not.toMatch(/mile|zone|\$/i);
  });
});
