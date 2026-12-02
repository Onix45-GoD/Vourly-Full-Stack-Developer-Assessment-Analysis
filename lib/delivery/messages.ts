import { formatCentsAsDollars } from "./currency";
import type {
  BaleType,
  DeliveryRequestInput,
  DeliveryResult,
  FeeZone,
} from "./types";

/** The store's phone number, exactly as written in the brief. */
export const BUSINESS_PHONE_DISPLAY = "(352) 528-1255";

/** Exact wording required by the brief for deliveries over 40.0 miles. */
export const CUSTOM_QUOTE_MESSAGE = `Call for a custom quote: ${BUSINESS_PHONE_DISPLAY}`;

const ZONE_LABELS: Record<FeeZone, string> = {
  zone_1: "Zone 1",
  zone_2: "Zone 2",
};

const BALE_TYPE_LABELS: Record<BaleType, string> = {
  "2-string": "two-string",
  "3-string": "three-string",
};

/**
 * The customer-facing sentence for a delivery result. It states the fee or the
 * reason the order does not qualify yet. It never says a delivery is confirmed:
 * every saved request still needs a call from staff.
 */
export function deliveryResultMessage(
  input: DeliveryRequestInput,
  result: DeliveryResult,
): string {
  switch (result.outcome) {
    case "eligible":
      return `${ZONE_LABELS[result.zone]} delivery fee: ${formatCentsAsDollars(result.deliveryFeeCents)}.`;

    case "below_minimum": {
      const bales = result.additionalBales === 1 ? "bale" : "bales";
      return (
        `${ZONE_LABELS[result.zone]} delivery (${formatCentsAsDollars(result.deliveryFeeCents)}) ` +
        `needs at least ${result.minimumBales} ${BALE_TYPE_LABELS[input.baleType]} bales. ` +
        `Add ${result.additionalBales} more ${bales} to qualify.`
      );
    }

    case "custom_quote":
      return CUSTOM_QUOTE_MESSAGE;

    case "unsupported_zip":
      return `We don't have a delivery distance for ZIP ${input.zipCode}. Call for a quote: ${BUSINESS_PHONE_DISPLAY}`;
  }
}
