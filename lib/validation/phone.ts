// Server-side only. The `max` metadata is about 150 KB; do not import this
// module from a client component.
import { parsePhoneNumberFromString } from "libphonenumber-js/max";

/** Digits, spaces and the punctuation used in ordinary US phone formats. */
const ALLOWED_CHARACTERS = /^[0-9 ().+-]+$/;

/** Longest raw input worth parsing. A formatted US number is under 20. */
const MAX_RAW_LENGTH = 32;

/** The shape stored in the database: +1, then a ten-digit NANP number. */
const E164_US = /^\+1[2-9][0-9]{2}[2-9][0-9]{6}$/;

/**
 * Returns a US phone number in E.164 form (`+13525281255`), or `null` when the
 * input is not a valid US number.
 *
 * "Valid" means the digits match a US numbering range. It does not mean the
 * number is in service or reachable.
 *
 * Rejected on purpose:
 * - other countries, including the ones that share the +1 calling code
 *   (Canada, the Caribbean, and US territories with their own region code);
 * - extensions;
 * - any text or symbols around or inside the number.
 */
export function normalizeUsPhone(value: string): string | null {
  const trimmed = value.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_RAW_LENGTH ||
    !ALLOWED_CHARACTERS.test(trimmed)
  ) {
    return null;
  }

  let parsed;
  try {
    // `extract: false` demands that the whole string is the phone number.
    parsed = parsePhoneNumberFromString(trimmed, {
      defaultCountry: "US",
      extract: false,
    });
  } catch {
    return null;
  }

  if (
    !parsed ||
    parsed.ext !== undefined ||
    parsed.country !== "US" || // +1 alone does not mean United States
    !parsed.isValid()
  ) {
    return null;
  }

  return E164_US.test(parsed.number) ? parsed.number : null;
}
