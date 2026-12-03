import type { BaleType } from "../delivery/types";

/**
 * The five values a customer supplies, after validation and normalisation.
 * Nothing calculated (outcome, fee, zone and so on) belongs here: those are
 * derived on the server and again in the database, never accepted from a caller.
 */
export interface CustomerInput {
  /** Trimmed, 1 to 100 characters. */
  customerName: string;
  /** E.164, always `+1` followed by ten digits. */
  phone: string;
  /** Exactly five digits, kept as text so leading zeros survive. */
  zipCode: string;
  baleType: BaleType;
  /** Whole number from 1 to 2,147,483,647. */
  baleCount: number;
}

export const CUSTOMER_FIELDS = [
  "customerName",
  "phone",
  "zipCode",
  "baleType",
  "baleCount",
] as const satisfies readonly (keyof CustomerInput)[];

export type CustomerField = (typeof CUSTOMER_FIELDS)[number];

export type FieldErrorCode =
  | "required"
  | "invalid"
  | "too_long"
  | "out_of_range";

export interface FieldError {
  /** Stable identifier for code and tests. */
  code: FieldErrorCode;
  /** Customer-facing text. Never contains what the customer typed. */
  message: string;
}

export type FieldErrors = Partial<Record<CustomerField, FieldError>>;

/** A problem with the request as a whole, not with one field. */
export interface FormError {
  code: "invalid_request" | "unexpected_fields";
  message: string;
}

export type ValidationResult =
  | { success: true; data: CustomerInput }
  | { success: false; fieldErrors: FieldErrors; formError?: FormError };
