import { BUSINESS_PHONE_DISPLAY } from "../delivery/messages";

// Customer-facing messages for a submission that did not go through. This file
// is safe to import from client components: it has no server-only dependency.

/** A valid request reached the server but could not be stored. */
export const SAVE_FAILED_MESSAGE = `We could not send your request. Nothing was saved. Please try again, or call us at ${BUSINESS_PHONE_DISPLAY}.`;

/**
 * The browser never got an answer from the server. The request may or may not
 * have been stored, so this message does not claim either.
 */
export const NO_RESPONSE_MESSAGE = `We could not confirm that your request was sent. Please check your connection and try again, or call us at ${BUSINESS_PHONE_DISPLAY}.`;
