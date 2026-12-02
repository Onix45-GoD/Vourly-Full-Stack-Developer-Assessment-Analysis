import {
  BALE_TYPES,
  type BaleType,
  type DeliveryRequestInput,
  type DeliveryResult,
  type DeliveryZone,
  type FeeZone,
} from "./types";
import { lookupDistanceMiles } from "./zip-distances";

/** Largest value a PostgreSQL `integer` column can hold. */
export const MAX_BALE_COUNT = 2_147_483_647;

/**
 * The delivery rules from the brief. The SQL trigger in supabase/migrations
 * repeats these values; change both together.
 */
const ZONE_1_MAX_MILES = 25.0;
const ZONE_2_MAX_MILES = 40.0;

const ZONE_RULES: Record<
  FeeZone,
  { deliveryFeeCents: number; minimumBales: Record<BaleType, number> }
> = {
  zone_1: {
    deliveryFeeCents: 4000,
    minimumBales: { "3-string": 10, "2-string": 15 },
  },
  zone_2: {
    deliveryFeeCents: 5500,
    minimumBales: { "3-string": 25, "2-string": 40 },
  },
};

/**
 * Thrown when the rules are called with input that validation should already
 * have rejected. Invalid input never produces a delivery outcome.
 */
export class InvalidDeliveryInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDeliveryInputError";
  }
}

/** Both boundaries are inclusive: 25.0 is Zone 1 and 40.0 is Zone 2. */
export function zoneForDistance(distanceMiles: number): DeliveryZone {
  if (!Number.isFinite(distanceMiles) || distanceMiles < 0) {
    throw new InvalidDeliveryInputError(
      `Distance must be zero or more miles, received ${distanceMiles}.`,
    );
  }
  if (distanceMiles <= ZONE_1_MAX_MILES) return "zone_1";
  if (distanceMiles <= ZONE_2_MAX_MILES) return "zone_2";
  return "custom";
}

function assertValidInput({ baleType, baleCount }: DeliveryRequestInput): void {
  if (!BALE_TYPES.includes(baleType)) {
    throw new InvalidDeliveryInputError(
      `Bale type must be one of ${BALE_TYPES.join(", ")}.`,
    );
  }
  if (
    !Number.isInteger(baleCount) ||
    baleCount < 1 ||
    baleCount > MAX_BALE_COUNT
  ) {
    throw new InvalidDeliveryInputError(
      `Bale count must be a whole number from 1 to ${MAX_BALE_COUNT}.`,
    );
  }
}

/**
 * Applies the delivery rules to one request. Pure: no I/O, no clock, no
 * randomness, and the input is not modified.
 */
export function evaluateDelivery(input: DeliveryRequestInput): DeliveryResult {
  assertValidInput(input);

  const distanceMiles = lookupDistanceMiles(input.zipCode);
  if (distanceMiles === undefined) {
    return {
      outcome: "unsupported_zip",
      distanceMiles: null,
      zone: null,
      deliveryFeeCents: null,
      minimumBales: null,
      additionalBales: null,
    };
  }

  const zone = zoneForDistance(distanceMiles);
  if (zone === "custom") {
    return {
      outcome: "custom_quote",
      distanceMiles,
      zone,
      deliveryFeeCents: null,
      minimumBales: null,
      additionalBales: null,
    };
  }

  const { deliveryFeeCents, minimumBales: minimumByBaleType } = ZONE_RULES[zone];
  const minimumBales = minimumByBaleType[input.baleType];
  const additionalBales = Math.max(minimumBales - input.baleCount, 0);

  if (additionalBales === 0) {
    return {
      outcome: "eligible",
      distanceMiles,
      zone,
      deliveryFeeCents,
      minimumBales,
      additionalBales,
    };
  }
  return {
    outcome: "below_minimum",
    distanceMiles,
    zone,
    deliveryFeeCents,
    minimumBales,
    additionalBales,
  };
}
