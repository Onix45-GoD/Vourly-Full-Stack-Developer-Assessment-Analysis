"use server";

import { saveDeliveryRequest } from "@/lib/delivery-requests/store";
import {
  readSubmittedFields,
  submitDeliveryRequest,
} from "@/lib/delivery-requests/submit";
import type { SaveResult, SubmissionState } from "@/lib/delivery-requests/types";
import { createDeliveryRequestsClient } from "@/lib/supabase/server-client";
import type { CustomerInput } from "@/lib/validation/types";

/**
 * Stores a validated request with the publishable key.
 *
 * Failures are logged with a reason and a database error code only. The
 * request itself is never logged, so no name or phone number reaches the logs.
 */
async function save(input: CustomerInput): Promise<SaveResult> {
  const client = createDeliveryRequestsClient();
  const result: SaveResult = client
    ? await saveDeliveryRequest(client, input)
    : { ok: false, reason: "not_configured" };

  if (!result.ok) {
    console.error("[delivery-request] not saved", {
      reason: result.reason,
      code: result.code ?? null,
    });
  }
  return result;
}

/**
 * Server Action for the delivery request form.
 *
 * Anyone can POST to a Server Action, so the form data is treated as untrusted:
 * it is validated here on the server, whatever the browser checked. There is no
 * sign-in to verify, because submitting a request is open to the public by
 * design; the database enforces what the public role may do.
 */
export async function submitDeliveryRequestAction(
  _previous: SubmissionState,
  formData: FormData,
): Promise<SubmissionState> {
  return submitDeliveryRequest(readSubmittedFields(formData), save);
}
