export const BALE_TYPES = ["2-string", "3-string"] as const;
export type BaleType = (typeof BALE_TYPES)[number];

/** A zone that has a flat fee and a minimum order. */
export type FeeZone = "zone_1" | "zone_2";
export type DeliveryZone = FeeZone | "custom";

export type DeliveryOutcome =
  | "eligible"
  | "below_minimum"
  | "custom_quote"
  | "unsupported_zip";

/** What the customer asks for. Already validated before it reaches the rules. */
export interface DeliveryRequestInput {
  zipCode: string;
  baleType: BaleType;
  baleCount: number;
}

/**
 * The outcome of applying the delivery rules. Every variant has the same six
 * properties, with `null` where a value does not apply, so the shape lines up
 * one-to-one with the calculated database columns.
 */
export type DeliveryResult =
  | {
      outcome: "eligible";
      distanceMiles: number;
      zone: FeeZone;
      deliveryFeeCents: number;
      minimumBales: number;
      additionalBales: 0;
    }
  | {
      outcome: "below_minimum";
      distanceMiles: number;
      zone: FeeZone;
      deliveryFeeCents: number;
      minimumBales: number;
      /** How many more bales the customer needs. Always 1 or more. */
      additionalBales: number;
    }
  | {
      outcome: "custom_quote";
      distanceMiles: number;
      zone: "custom";
      deliveryFeeCents: null;
      minimumBales: null;
      additionalBales: null;
    }
  | {
      outcome: "unsupported_zip";
      distanceMiles: null;
      zone: null;
      deliveryFeeCents: null;
      minimumBales: null;
      additionalBales: null;
    };
