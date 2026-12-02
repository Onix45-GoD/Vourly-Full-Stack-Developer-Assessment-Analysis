import { describe, expect, it } from "vitest";
import { validateCustomerInput } from "@/lib/validation/customer-input";
import type {
  CustomerField,
  FieldErrorCode,
  ValidationResult,
} from "@/lib/validation/types";

// Every expected value is a hand-written literal. All names and numbers are
// synthetic; (352) 528-1255 is the store's number from the brief.

const VALID_RAW = {
  customerName: "Johnrie Ellaga",
  phone: "(352) 528-1255",
  zipCode: "32696",
  baleType: "3-string",
  baleCount: "10",
} as const;

function raw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...VALID_RAW, ...overrides };
}

/** Asserts the result failed on exactly one field with the given code. */
function expectFieldError(
  result: ValidationResult,
  field: CustomerField,
  code: FieldErrorCode,
): void {
  expect(result.success).toBe(false);
  if (result.success) return;
  expect(Object.keys(result.fieldErrors)).toStrictEqual([field]);
  expect(result.fieldErrors[field]?.code).toBe(code);
  expect(result.formError).toBeUndefined();
}

function expectValid<F extends CustomerField>(
  result: ValidationResult,
  field: F,
  expected: unknown,
): void {
  expect(result).toMatchObject({ success: true });
  if (!result.success) return;
  expect(result.data[field]).toStrictEqual(expected);
}

describe("validateCustomerInput: all five fields valid", () => {
  it("returns normalised data and nothing else", () => {
    expect(validateCustomerInput(raw())).toStrictEqual({
      success: true,
      data: {
        customerName: "Johnrie Ellaga",
        phone: "+13525281255",
        zipCode: "32696",
        baleType: "3-string",
        baleCount: 10,
      },
    });
  });

  it("normalises every field in one pass", () => {
    const result = validateCustomerInput({
      customerName: "  O'Brien  ",
      phone: " 1 (415) 555-2671 ",
      zipCode: "00501",
      baleType: "2-string",
      baleCount: "0040",
    });
    expect(result).toStrictEqual({
      success: true,
      data: {
        customerName: "O'Brien",
        phone: "+14155552671",
        zipCode: "00501",
        baleType: "2-string",
        baleCount: 40,
      },
    });
  });

  it("returns a new object and does not modify the input", () => {
    const input = Object.freeze(raw());
    const result = validateCustomerInput(input);
    expect(input).toStrictEqual({ ...VALID_RAW });
    expect(result.success && result.data).not.toBe(input);
  });

  it("is deterministic", () => {
    expect(validateCustomerInput(raw())).toStrictEqual(validateCustomerInput(raw()));
  });
});

describe("customer name", () => {
  it.each([
    ["Johnrie Ellaga", "Johnrie Ellaga"],
    [" O'Brien ", "O'Brien"], // trimmed
    ["\tMaria Santos\n", "Maria Santos"],
    ["Mary-Jane O'Neil-Smith", "Mary-Jane O'Neil-Smith"],
    ["D’Angelo", "D’Angelo"], // typographic apostrophe
    ["José Álvarez", "José Álvarez"],
    ["Björk Guðmundsdóttir", "Björk Guðmundsdóttir"],
    ["Nguyễn Thị Minh", "Nguyễn Thị Minh"],
    ["李小龙", "李小龙"], // Chinese
    ["محمد علي", "محمد علي"], // Arabic
    ["X", "X"],
    ["Dr. J. Smith Jr.", "Dr. J. Smith Jr."],
  ])("accepts %j", (name, expected) => {
    expectValid(validateCustomerInput(raw({ customerName: name })), "customerName", expected);
  });

  it.each([
    ["empty string", ""],
    ["spaces only", "   "],
    ["tabs and newlines only", "\t\n "],
    ["null", null],
    ["undefined", undefined],
  ])("is required: %s", (_label, name) => {
    expectFieldError(validateCustomerInput(raw({ customerName: name })), "customerName", "required");
  });

  it("is required when the property is missing", () => {
    const withoutName = {
      phone: "(352) 528-1255",
      zipCode: "32696",
      baleType: "3-string",
      baleCount: "10",
    };
    expectFieldError(validateCustomerInput(withoutName), "customerName", "required");
  });

  it("accepts exactly 100 characters", () => {
    const name = "a".repeat(100);
    expectValid(validateCustomerInput(raw({ customerName: name })), "customerName", name);
  });

  it("rejects 101 characters", () => {
    expectFieldError(validateCustomerInput(raw({ customerName: "a".repeat(101) })), "customerName", "too_long");
  });

  it("counts the length after trimming", () => {
    const name = "a".repeat(100);
    expectValid(validateCustomerInput(raw({ customerName: `   ${name}   ` })), "customerName", name);
  });

  it("counts characters the way PostgreSQL does, not UTF-16 units", () => {
    // U+1F33E is one character in PostgreSQL but two UTF-16 units in JavaScript.
    const hundred = "\u{1F33E}".repeat(100);
    expect(hundred.length).toBe(200);
    expectValid(validateCustomerInput(raw({ customerName: hundred })), "customerName", hundred);
    expectFieldError(
      validateCustomerInput(raw({ customerName: "\u{1F33E}".repeat(101) })),
      "customerName",
      "too_long",
    );
  });

  it.each([
    ["number", 12345],
    ["boolean", true],
    ["array", ["Johnrie"]],
    ["object", { first: "Johnrie" }],
  ])("rejects a non-string value: %s", (_label, name) => {
    expectFieldError(validateCustomerInput(raw({ customerName: name })), "customerName", "invalid");
  });

  it.each([
    ["NUL character, which PostgreSQL text cannot store", "John\u0000Doe"],
    ["line break inside the name", "John\nDoe"],
    ["escape character", "John\u001bDoe"],
    ["unpaired surrogate, which is not valid Unicode", "John\ud83dDoe"],
  ])("rejects %s", (_label, name) => {
    expectFieldError(validateCustomerInput(raw({ customerName: name })), "customerName", "invalid");
  });
});

describe("phone", () => {
  it.each([
    ["3525281255", "+13525281255"],
    ["(352) 528-1255", "+13525281255"],
    ["352-528-1255", "+13525281255"],
    ["352 528 1255", "+13525281255"],
    ["+13525281255", "+13525281255"],
    ["+1 352 528 1255", "+13525281255"],
  ])("normalises %j to E.164", (phone, expected) => {
    expectValid(validateCustomerInput(raw({ phone })), "phone", expected);
  });

  it.each([
    ["empty string", ""],
    ["whitespace only", "   "],
    ["null", null],
    ["undefined", undefined],
  ])("is required: %s", (_label, phone) => {
    expectFieldError(validateCustomerInput(raw({ phone })), "phone", "required");
  });

  it.each([
    ["too short", "352528125"],
    ["too long", "35252812550"],
    ["invalid area code", "(052) 528-1255"],
    ["invalid exchange", "(352) 128-1255"],
    ["Canadian", "416-555-0123"],
    ["Caribbean", "(876) 555-0123"],
    ["other international", "+44 20 7946 0958"],
    ["extension", "352-528-1255 ext. 5"],
    ["surrounding text", "Call me at 352-528-1255"],
    ["number value", 3525281255],
    ["boolean", false],
    ["array", ["3525281255"]],
    ["object", { number: "3525281255" }],
  ])("is invalid: %s", (_label, phone) => {
    expectFieldError(validateCustomerInput(raw({ phone })), "phone", "invalid");
  });
});

describe("ZIP code", () => {
  it.each(["32696", "32621", "32669", "34470", "32601"])(
    "accepts the supported ZIP %s as a string",
    (zipCode) => {
      expectValid(validateCustomerInput(raw({ zipCode })), "zipCode", zipCode);
    },
  );

  it.each(["00501", "00000", "01001"])("preserves leading zeros in %s", (zipCode) => {
    const result = validateCustomerInput(raw({ zipCode }));
    expectValid(result, "zipCode", zipCode);
    expect(result.success && typeof result.data.zipCode).toBe("string");
  });

  it.each(["99999", "90210", "32697"])(
    "accepts %s: well formed but unsupported is not a validation error",
    (zipCode) => {
      expectValid(validateCustomerInput(raw({ zipCode })), "zipCode", zipCode);
    },
  );

  it.each([
    ["empty string", ""],
    ["null", null],
    ["undefined", undefined],
  ])("is required: %s", (_label, zipCode) => {
    expectFieldError(validateCustomerInput(raw({ zipCode })), "zipCode", "required");
  });

  it.each([
    ["four digits", "3269"],
    ["six digits", "326960"],
    ["letter inside", "32A96"],
    ["letters only", "abcde"],
    ["ZIP+4", "32696-1234"],
    ["leading space", " 32696"],
    ["trailing space", "32696 "],
    ["space inside", "32 696"],
    ["whitespace only", "     "],
    ["trailing newline", "32696\n"],
    ["full-width digits", "３２６９６"],
    ["Arabic-Indic digits", "٣٢٦٩٦"],
    ["negative", "-3269"],
    ["decimal", "3269.6"],
    ["number value", 32696],
    ["array", ["32696"]],
    ["object", { zip: "32696" }],
  ])("is invalid: %s", (_label, zipCode) => {
    expectFieldError(validateCustomerInput(raw({ zipCode })), "zipCode", "invalid");
  });
});

describe("bale type", () => {
  it.each(["2-string", "3-string"])("accepts %s", (baleType) => {
    expectValid(validateCustomerInput(raw({ baleType })), "baleType", baleType);
  });

  it.each([
    ["empty string", ""],
    ["null", null],
    ["undefined", undefined],
  ])("is required: %s", (_label, baleType) => {
    expectFieldError(validateCustomerInput(raw({ baleType })), "baleType", "required");
  });

  it.each([
    ["2", "2"],
    ["3", "3"],
    ["2 string", "2 string"],
    ["3 string", "3 string"],
    ["4-string", "4-string"],
    ["wrong case", "3-String"],
    ["words", "three-string"],
    ["leading space", " 3-string"],
    ["trailing space", "3-string "],
    ["both values", "2-string,3-string"],
    ["number value", 3],
    ["boolean", true],
    ["array", ["3-string"]],
    ["object", { type: "3-string" }],
  ])("is invalid: %s", (_label, baleType) => {
    expectFieldError(validateCustomerInput(raw({ baleType })), "baleType", "invalid");
  });
});

describe("bale count", () => {
  it.each([
    ["1", 1],
    ["10", 10],
    ["25", 25],
    ["1000", 1000],
    ["2147483647", 2147483647], // PostgreSQL integer maximum
    ["007", 7], // digits only; leading zeros carry no meaning
  ])("accepts %j as the number %i", (baleCount, expected) => {
    const result = validateCustomerInput(raw({ baleCount }));
    expectValid(result, "baleCount", expected);
    expect(result.success && typeof result.data.baleCount).toBe("number");
  });

  it.each([
    ["empty string", ""],
    ["null", null],
    ["undefined", undefined],
  ])("is required: %s", (_label, baleCount) => {
    expectFieldError(validateCustomerInput(raw({ baleCount })), "baleCount", "required");
  });

  it.each([
    ["zero", "0"],
    ["zero with leading zeros", "000"],
    ["one above the integer maximum", "2147483648"],
    ["far above the integer maximum", "99999999999999999999"],
    ["above the JavaScript safe integer range", "9007199254740993"],
  ])("is out of range: %s", (_label, baleCount) => {
    expectFieldError(validateCustomerInput(raw({ baleCount })), "baleCount", "out_of_range");
  });

  it.each([
    ["negative", "-1"],
    ["negative zero", "-0"],
    ["explicit plus sign", "+5"],
    ["decimal", "1.5"],
    ["decimal that equals a whole number", "10.0"],
    ["scientific notation", "1e3"],
    ["scientific notation, upper case", "1E3"],
    ["hexadecimal", "0x10"],
    ["words", "ten"],
    ["digits followed by text", "10 bales"],
    ["thousands separator", "1,000"],
    ["leading space", " 10"],
    ["trailing space", "10 "],
    ["whitespace only", "   "],
    ["full-width digits", "１０"],
    ["Arabic-Indic digits", "١٠"],
    ["Infinity", "Infinity"],
    ["NaN", "NaN"],
    ["number value", 10],
    ["decimal number value", 1.5],
    ["boolean", true],
    ["array", ["10"]],
    ["object", { count: "10" }],
  ])("is invalid: %s", (_label, baleCount) => {
    expectFieldError(validateCustomerInput(raw({ baleCount })), "baleCount", "invalid");
  });
});

describe("validateCustomerInput: several invalid fields at once", () => {
  it("reports every invalid field and leaves out the valid ones", () => {
    const result = validateCustomerInput({
      customerName: "   ",
      phone: "416-555-0123",
      zipCode: "3269",
      baleType: "3-string",
      baleCount: "0",
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(result.fieldErrors).sort()).toStrictEqual([
      "baleCount",
      "customerName",
      "phone",
      "zipCode",
    ]);
    expect(result.fieldErrors.customerName?.code).toBe("required");
    expect(result.fieldErrors.phone?.code).toBe("invalid");
    expect(result.fieldErrors.zipCode?.code).toBe("invalid");
    expect(result.fieldErrors.baleCount?.code).toBe("out_of_range");
    expect(result.fieldErrors.baleType).toBeUndefined();
  });

  it("reports all five fields as required for an empty object", () => {
    const result = validateCustomerInput({});
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(result.fieldErrors).sort()).toStrictEqual([
      "baleCount",
      "baleType",
      "customerName",
      "phone",
      "zipCode",
    ]);
    for (const error of Object.values(result.fieldErrors)) {
      expect(error.code).toBe("required");
    }
  });

  it("never returns data on failure", () => {
    const result = validateCustomerInput(raw({ zipCode: "abc" }));
    expect(result.success).toBe(false);
    expect(result).not.toHaveProperty("data");
  });
});

describe("validateCustomerInput: field error structure", () => {
  it("each error has a code and a customer-facing message", () => {
    const result = validateCustomerInput({});
    expect(result.success).toBe(false);
    if (result.success) return;
    for (const error of Object.values(result.fieldErrors)) {
      expect(Object.keys(error).sort()).toStrictEqual(["code", "message"]);
      expect(error.message.length).toBeGreaterThan(0);
    }
  });

  it.each<[Record<string, unknown>, CustomerField, string]>([
    [{ customerName: "" }, "customerName", "Enter your name."],
    [{ customerName: "a".repeat(101) }, "customerName", "Name must be 100 characters or fewer."],
    [{ customerName: "John\u0000Doe" }, "customerName", "Enter a valid name."],
    [{ phone: "" }, "phone", "Enter your phone number."],
    [{ phone: "416-555-0123" }, "phone", "Enter a valid US phone number, for example (352) 555-0123."],
    [{ zipCode: "" }, "zipCode", "Enter your ZIP code."],
    [{ zipCode: "3269" }, "zipCode", "ZIP code must be exactly 5 digits."],
    [{ baleType: "" }, "baleType", "Choose a bale type."],
    [{ baleType: "4-string" }, "baleType", "Choose 2-string or 3-string bales."],
    [{ baleCount: "" }, "baleCount", "Enter the number of bales."],
    [{ baleCount: "1.5" }, "baleCount", "Number of bales must be a whole number, using digits only."],
    [{ baleCount: "0" }, "baleCount", "Number of bales must be between 1 and 2,147,483,647."],
  ])("message for %j", (overrides, field, expectedMessage) => {
    const result = validateCustomerInput(raw(overrides));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fieldErrors[field]?.message).toBe(expectedMessage);
  });

  it("never repeats what the customer typed in an error message", () => {
    const result = validateCustomerInput({
      customerName: "Private\u0000Name",
      phone: "+44 20 7946 0958",
      zipCode: "SECRET",
      baleType: "mystery-bale",
      baleCount: "12345abc",
    });
    expect(result.success).toBe(false);
    const serialised = JSON.stringify(result);
    for (const typed of ["Private", "7946", "SECRET", "mystery-bale", "12345abc"]) {
      expect(serialised).not.toContain(typed);
    }
  });
});

describe("validateCustomerInput: unexpected properties are rejected", () => {
  it.each([
    "outcome",
    "distanceMiles",
    "zone",
    "deliveryFeeCents",
    "minimumBales",
    "additionalBales",
    "id",
    "createdAt",
    // the database spellings of the same values
    "distance_miles",
    "delivery_fee_cents",
    "minimum_bales",
    "additional_bales",
    "created_at",
    "customer_name",
    "zip_code",
    "anythingElse",
  ])("rejects an otherwise valid request that also sends %s", (property) => {
    const result = validateCustomerInput(raw({ [property]: "eligible" }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.formError?.code).toBe("unexpected_fields");
    expect(result).not.toHaveProperty("data");
  });

  it("rejects a full set of fabricated delivery values", () => {
    const result = validateCustomerInput(
      raw({
        outcome: "eligible",
        distanceMiles: 3,
        zone: "zone_1",
        deliveryFeeCents: 0,
        minimumBales: 1,
        additionalBales: 0,
      }),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.formError).toStrictEqual({
      code: "unexpected_fields",
      message: "This request contains fields that are not accepted.",
    });
  });

  it("rejects an own __proto__ property, as produced by JSON.parse", () => {
    const parsed: unknown = JSON.parse(
      '{"customerName":"Johnrie Ellaga","phone":"3525281255","zipCode":"32696","baleType":"3-string","baleCount":"10","__proto__":{"outcome":"eligible"}}',
    );
    const result = validateCustomerInput(parsed);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.formError?.code).toBe("unexpected_fields");
  });

  it("does not name the unexpected properties in the error", () => {
    const result = validateCustomerInput(raw({ deliveryFeeCents: 0 }));
    expect(JSON.stringify(result)).not.toContain("deliveryFeeCents");
  });

  it("reports unexpected properties together with field errors", () => {
    const result = validateCustomerInput(raw({ zipCode: "abc", outcome: "eligible" }));
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.formError?.code).toBe("unexpected_fields");
    expect(result.fieldErrors.zipCode?.code).toBe("invalid");
  });

  it("ignores inherited properties and reads only the object's own values", () => {
    const inherited = Object.create({ outcome: "eligible", ...VALID_RAW }) as Record<string, unknown>;
    const result = validateCustomerInput(inherited);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(result.fieldErrors)).toHaveLength(5);
  });
});

describe("validateCustomerInput: input that is not an object", () => {
  it.each([
    ["null", null],
    ["undefined", undefined],
    ["string", "customerName=Johnrie"],
    ["number", 42],
    ["boolean", true],
    ["array", [VALID_RAW]],
    ["function", () => VALID_RAW],
    ["symbol", Symbol("input")],
    ["bigint", BigInt(10)],
  ])("returns an invalid-request error for %s and does not throw", (_label, input) => {
    let result: ValidationResult | undefined;
    expect(() => {
      result = validateCustomerInput(input);
    }).not.toThrow();
    expect(result).toStrictEqual({
      success: false,
      fieldErrors: {},
      formError: { code: "invalid_request", message: "This request could not be read." },
    });
  });

  it.each([
    ["Date", new Date(0)],
    ["Map", new Map(Object.entries(VALID_RAW))],
    ["object with no prototype and no fields", Object.create(null) as object],
  ])("treats %s as an object with no fields and does not throw", (_label, input) => {
    const result = validateCustomerInput(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(Object.keys(result.fieldErrors)).toHaveLength(5);
  });

  it("accepts an object with no prototype that has the five fields", () => {
    const input = Object.assign(Object.create(null) as object, VALID_RAW);
    expect(validateCustomerInput(input)).toMatchObject({ success: true });
  });
});
