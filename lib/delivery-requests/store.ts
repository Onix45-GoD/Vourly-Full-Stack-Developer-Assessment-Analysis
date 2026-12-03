import type { CustomerInput } from "../validation/types";
import type { DeliveryRequestRow, SaveFailureReason, SaveResult } from "./types";

/**
 * The one database operation the app performs, described as narrowly as
 * possible: insert a row into `delivery_requests` and learn whether it worked.
 * There is deliberately no way to read a row back through this interface.
 */
export interface DeliveryRequestsClient {
  from(table: "delivery_requests"): {
    insert(row: DeliveryRequestRow): PromiseLike<{
      error: { code?: string | null } | null;
    }>;
  };
}

/** Maps the validated request onto the five database columns. */
export function toDeliveryRequestRow(input: CustomerInput): DeliveryRequestRow {
  return {
    customer_name: input.customerName,
    phone: input.phone,
    zip_code: input.zipCode,
    bale_type: input.baleType,
    bale_count: input.baleCount,
  };
}

function failureReason(code: string | undefined): SaveFailureReason {
  // 23xxx: the database refused the values (a constraint). 42501: the role is
  // not allowed to do this, for example if a protected column were named.
  if (code?.startsWith("23")) return "rejected_by_database";
  if (code === "42501") return "permission_denied";
  return "unavailable";
}

/**
 * Inserts one request and does not ask for the row back.
 *
 * The public role has no SELECT privilege, so adding `.select()` (or
 * `RETURNING`) would make every insert fail. The database fills in the id, the
 * timestamp and every calculated column itself.
 *
 * Only the error code is kept. The error message and details can contain the
 * submitted values, so they are not returned or logged.
 */
export async function saveDeliveryRequest(
  client: DeliveryRequestsClient,
  input: CustomerInput,
): Promise<SaveResult> {
  try {
    const { error } = await client
      .from("delivery_requests")
      .insert(toDeliveryRequestRow(input));
    if (!error) return { ok: true };
    const code = error.code ?? undefined;
    return { ok: false, reason: failureReason(code), ...(code ? { code } : {}) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
