import { MAX_BALE_COUNT } from "../delivery/rules";
import { BALE_TYPES, type BaleType } from "../delivery/types";
import { normalizeUsPhone } from "./phone";
import {
  CUSTOMER_FIELDS,
  type CustomerField,
  type FieldError,
  type FieldErrorCode,
  type FieldErrors,
  type ValidationResult,
} from "./types";

const MAX_NAME_CHARACTERS = 100;

type FieldResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: FieldError };

function ok<T>(value: T): FieldResult<T> {
  return { ok: true, value };
}

function fail(code: FieldErrorCode, message: string): FieldResult<never> {
  return { ok: false, error: { code, message } };
}

/** Missing, null and empty-string values all mean "nothing was entered". */
function isMissing(value: unknown): value is undefined | null | "" {
  return value === undefined || value === null || value === "";
}

function validateCustomerName(value: unknown): FieldResult<string> {
  if (isMissing(value)) return fail("required", "Enter your name.");
  if (typeof value !== "string") return fail("invalid", "Enter a valid name.");

  const name = value.trim();
  if (name === "") return fail("required", "Enter your name.");

  // No alphabet restriction: names in any script are accepted. Only text that
  // cannot be stored or displayed is refused: control characters (PostgreSQL
  // text cannot hold NUL) and unpaired surrogates, which are not valid Unicode.
  if (!name.isWellFormed() || /\p{Cc}/u.test(name)) {
    return fail("invalid", "Enter a valid name.");
  }

  // PostgreSQL's char_length() counts code points, not UTF-16 units, so count
  // the same way. A string longer than 2 units per allowed character cannot fit.
  if (
    name.length > MAX_NAME_CHARACTERS * 2 ||
    Array.from(name).length > MAX_NAME_CHARACTERS
  ) {
    return fail(
      "too_long",
      `Name must be ${MAX_NAME_CHARACTERS} characters or fewer.`,
    );
  }

  return ok(name);
}

function validatePhone(value: unknown): FieldResult<string> {
  const invalid = fail(
    "invalid",
    "Enter a valid US phone number, for example (352) 555-0123.",
  );
  if (isMissing(value)) return fail("required", "Enter your phone number.");
  if (typeof value !== "string") return invalid;
  if (value.trim() === "") return fail("required", "Enter your phone number.");

  const phone = normalizeUsPhone(value);
  return phone === null ? invalid : ok(phone);
}

function validateZipCode(value: unknown): FieldResult<string> {
  if (isMissing(value)) return fail("required", "Enter your ZIP code.");
  // Format only. Whether we deliver to the ZIP is a delivery rule, not a
  // validation rule: an unlisted ZIP is valid input with outcome unsupported_zip.
  if (typeof value !== "string" || !/^[0-9]{5}$/.test(value)) {
    return fail("invalid", "ZIP code must be exactly 5 digits.");
  }
  return ok(value);
}

function validateBaleType(value: unknown): FieldResult<BaleType> {
  if (isMissing(value)) return fail("required", "Choose a bale type.");
  const match = BALE_TYPES.find((baleType) => baleType === value);
  return match === undefined
    ? fail("invalid", "Choose 2-string or 3-string bales.")
    : ok(match);
}

function validateBaleCount(value: unknown): FieldResult<number> {
  if (isMissing(value)) return fail("required", "Enter the number of bales.");
  // Digits only: no sign, decimal point, exponent, separator or whitespace.
  // Nothing is rounded or truncated.
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
    return fail(
      "invalid",
      "Number of bales must be a whole number, using digits only.",
    );
  }

  const outOfRange = fail(
    "out_of_range",
    `Number of bales must be between 1 and ${MAX_BALE_COUNT.toLocaleString("en-US")}.`,
  );
  // Compare by length before converting, so a huge digit string never becomes
  // an imprecise JavaScript number.
  const significantDigits = value.replace(/^0+/, "");
  if (significantDigits === "" || significantDigits.length > 10) {
    return outOfRange;
  }
  const baleCount = Number(significantDigits);
  return baleCount > MAX_BALE_COUNT ? outOfRange : ok(baleCount);
}

/**
 * Validates and normalises a raw delivery request.
 *
 * Accepts `unknown` because it sits on the trust boundary: the caller passes
 * whatever arrived from the browser. Ordinary validation failures are returned,
 * never thrown. The module is pure: no network, database, environment or clock.
 *
 * Only the five customer fields are accepted. Any other property, such as a
 * caller-supplied `outcome` or `deliveryFeeCents`, makes the request fail.
 */
export function validateCustomerInput(input: unknown): ValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      success: false,
      fieldErrors: {},
      formError: {
        code: "invalid_request",
        message: "This request could not be read.",
      },
    };
  }

  const knownFields: readonly PropertyKey[] = CUSTOMER_FIELDS;
  const hasUnexpectedFields = Reflect.ownKeys(input).some(
    (key) => !knownFields.includes(key),
  );

  // Read own properties only, so nothing is picked up from a prototype.
  const read = (field: CustomerField): unknown =>
    Object.hasOwn(input, field)
      ? (input as Record<CustomerField, unknown>)[field]
      : undefined;

  const customerName = validateCustomerName(read("customerName"));
  const phone = validatePhone(read("phone"));
  const zipCode = validateZipCode(read("zipCode"));
  const baleType = validateBaleType(read("baleType"));
  const baleCount = validateBaleCount(read("baleCount"));

  if (
    customerName.ok &&
    phone.ok &&
    zipCode.ok &&
    baleType.ok &&
    baleCount.ok &&
    !hasUnexpectedFields
  ) {
    return {
      success: true,
      data: {
        customerName: customerName.value,
        phone: phone.value,
        zipCode: zipCode.value,
        baleType: baleType.value,
        baleCount: baleCount.value,
      },
    };
  }

  const fieldErrors: FieldErrors = {};
  if (!customerName.ok) fieldErrors.customerName = customerName.error;
  if (!phone.ok) fieldErrors.phone = phone.error;
  if (!zipCode.ok) fieldErrors.zipCode = zipCode.error;
  if (!baleType.ok) fieldErrors.baleType = baleType.error;
  if (!baleCount.ok) fieldErrors.baleCount = baleCount.error;

  if (hasUnexpectedFields) {
    return {
      success: false,
      fieldErrors,
      formError: {
        code: "unexpected_fields",
        message: "This request contains fields that are not accepted.",
      },
    };
  }
  return { success: false, fieldErrors };
}
