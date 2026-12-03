import { deliveryResultMessage } from "../delivery/messages";
import { evaluateDelivery } from "../delivery/rules";
import { validateCustomerInput } from "../validation/customer-input";
import { CUSTOMER_FIELDS } from "../validation/types";
import { SAVE_FAILED_MESSAGE } from "./messages";
import type { SaveDeliveryRequest, SubmissionState } from "./types";

// Server-side logic for one submission. No framework and no database client
// here: the caller passes in the function that stores the request.

export { SAVE_FAILED_MESSAGE };

/**
 * Turns submitted form data into the plain object the validator expects.
 *
 * Every submitted field is passed on, so a forged extra field such as `outcome`
 * reaches the validator and is refused there. Only the `$ACTION_` entries that
 * React adds to a form post are dropped. A field sent more than once becomes an
 * array, and an uploaded file stays a file; the validator rejects both.
 */
export function readSubmittedFields(formData: FormData): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const name of new Set(formData.keys())) {
    if (name.startsWith("$ACTION_")) continue;
    const values = formData.getAll(name);
    fields[name] = values.length === 1 ? values[0] : values;
  }
  return fields;
}

/**
 * Validates a raw request, works out the delivery result and stores the request.
 *
 * - Invalid input is never stored.
 * - Only the five validated customer values are passed to `save`. The delivery
 *   result is not sent to the database; the database calculates its own.
 * - The returned state never contains the customer's name or phone number.
 */
export async function submitDeliveryRequest(
  raw: unknown,
  save: SaveDeliveryRequest,
): Promise<SubmissionState> {
  const validation = validateCustomerInput(raw);
  if (!validation.success) {
    const fieldErrors: Partial<Record<(typeof CUSTOMER_FIELDS)[number], string>> = {};
    for (const field of CUSTOMER_FIELDS) {
      const error = validation.fieldErrors[field];
      if (error) fieldErrors[field] = error.message;
    }
    return {
      status: "invalid",
      fieldErrors,
      ...(validation.formError ? { formError: validation.formError.message } : {}),
    };
  }

  const { zipCode, baleType, baleCount } = validation.data;
  const input = { zipCode, baleType, baleCount };
  const result = evaluateDelivery(input);

  let saved;
  try {
    saved = await save(validation.data);
  } catch {
    saved = { ok: false as const, reason: "unavailable" as const };
  }
  if (!saved.ok) {
    return { status: "error", message: SAVE_FAILED_MESSAGE };
  }

  return {
    status: "saved",
    input,
    result,
    message: deliveryResultMessage(input, result),
  };
}
