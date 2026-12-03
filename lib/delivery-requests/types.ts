import type { DeliveryRequestInput, DeliveryResult } from "../delivery/types";
import type { CustomerField, CustomerInput } from "../validation/types";

// Types only. Client components may import this file: it has no runtime code,
// so it never pulls the validation library into the browser bundle.

/** The exact row sent to the database: the five customer columns, nothing else. */
export interface DeliveryRequestRow {
  customer_name: string;
  phone: string;
  zip_code: string;
  bale_type: string;
  bale_count: number;
}

/** Why a save failed. Used for logging and tests, never shown to the customer. */
export type SaveFailureReason =
  | "not_configured"
  | "rejected_by_database"
  | "permission_denied"
  | "unavailable";

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: SaveFailureReason; code?: string };

/** Stores one validated request. Injected so the logic can be tested without a database. */
export type SaveDeliveryRequest = (input: CustomerInput) => Promise<SaveResult>;

/**
 * What the Server Action returns to the browser. It is shaped for the page and
 * holds no database record: no id, no timestamp, and no name or phone number.
 */
export type SubmissionState =
  | { status: "idle" }
  | {
      /** The request was not saved. Messages are customer-facing. */
      status: "invalid";
      fieldErrors: Partial<Record<CustomerField, string>>;
      formError?: string;
    }
  | {
      /** The request was saved. This is never a delivery confirmation. */
      status: "saved";
      input: DeliveryRequestInput;
      result: DeliveryResult;
      message: string;
    }
  | {
      /** The request was valid but could not be saved. */
      status: "error";
      message: string;
    };

export const IDLE_SUBMISSION: SubmissionState = { status: "idle" };
