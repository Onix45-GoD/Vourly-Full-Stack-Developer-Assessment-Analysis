import { deliveryResultMessage } from "./messages";
import {
  InvalidDeliveryInputError,
  MAX_BALE_COUNT,
  evaluateDelivery,
} from "./rules";
import {
  BALE_TYPES,
  type BaleType,
  type DeliveryRequestInput,
  type DeliveryResult,
} from "./types";

/** The three form values that decide the delivery result, exactly as typed. */
export interface DeliveryPreviewFields {
  zipCode: string;
  baleType: string;
  baleCount: string;
}

export type DeliveryPreviewField = keyof DeliveryPreviewFields;

export type DeliveryPreview =
  | {
      /** Not enough usable input yet. `needs` lists the fields to fix, in form order. */
      status: "waiting";
      needs: DeliveryPreviewField[];
    }
  | {
      status: "ready";
      input: DeliveryRequestInput;
      result: DeliveryResult;
      /** Customer-facing sentence from the rules module. */
      message: string;
    };

function parseBaleType(value: string): BaleType | undefined {
  return BALE_TYPES.find((baleType) => baleType === value);
}

/** Digits only, 1 to the integer maximum. Returns undefined for anything else. */
function parseBaleCount(value: string): number | undefined {
  if (!/^[0-9]+$/.test(value)) return undefined;
  const significantDigits = value.replace(/^0+/, "");
  if (significantDigits === "" || significantDigits.length > 10) return undefined;
  const baleCount = Number(significantDigits);
  return baleCount > MAX_BALE_COUNT ? undefined : baleCount;
}

/**
 * Turns the raw form strings into a live delivery preview.
 *
 * This is a display helper for the browser. It only checks that the three
 * values are well formed enough to ask the rules engine; the rules themselves
 * stay in `evaluateDelivery()`. The authoritative validation of a submitted
 * request happens on the server in `lib/validation`.
 */
export function getDeliveryPreview(fields: DeliveryPreviewFields): DeliveryPreview {
  const zipCode = /^[0-9]{5}$/.test(fields.zipCode) ? fields.zipCode : undefined;
  const baleType = parseBaleType(fields.baleType);
  const baleCount = parseBaleCount(fields.baleCount);

  if (zipCode === undefined || baleType === undefined || baleCount === undefined) {
    const needs: DeliveryPreviewField[] = [];
    if (zipCode === undefined) needs.push("zipCode");
    if (baleType === undefined) needs.push("baleType");
    if (baleCount === undefined) needs.push("baleCount");
    return { status: "waiting", needs };
  }

  const input: DeliveryRequestInput = { zipCode, baleType, baleCount };
  try {
    const result = evaluateDelivery(input);
    return {
      status: "ready",
      input,
      result,
      message: deliveryResultMessage(input, result),
    };
  } catch (error) {
    // The checks above should make this unreachable. If the rules engine still
    // refuses the input, show the prompt again instead of breaking the page.
    if (error instanceof InvalidDeliveryInputError) {
      return { status: "waiting", needs: ["zipCode", "baleType", "baleCount"] };
    }
    throw error;
  }
}
