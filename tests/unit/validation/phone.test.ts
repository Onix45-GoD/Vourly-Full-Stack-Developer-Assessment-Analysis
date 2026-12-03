import { describe, expect, it } from "vitest";
import { normalizeUsPhone } from "@/lib/validation/phone";

// Expected values are written by hand. (352) 528-1255 is the store's own number
// from the brief; 352 is a Florida area code. No number here is a real customer.

describe("normalizeUsPhone: accepts common US formats", () => {
  it.each([
    ["3525281255", "+13525281255"], // 10 digits
    ["(352) 528-1255", "+13525281255"], // parentheses
    ["(352)528-1255", "+13525281255"],
    ["352-528-1255", "+13525281255"], // hyphens
    ["352 528 1255", "+13525281255"], // spaces
    ["352.528.1255", "+13525281255"], // dots
    ["+13525281255", "+13525281255"], // E.164
    ["+1 352 528 1255", "+13525281255"],
    ["+1 (352) 528-1255", "+13525281255"],
    ["1 (352) 528-1255", "+13525281255"], // national with leading 1
    ["1-352-528-1255", "+13525281255"],
    ["  352-528-1255  ", "+13525281255"], // surrounding whitespace is trimmed
    ["4155552671", "+14155552671"],
    ["(415) 555-2671", "+14155552671"],
  ])("%j becomes %s", (raw, expected) => {
    expect(normalizeUsPhone(raw)).toBe(expected);
  });
});

describe("normalizeUsPhone: rejects numbers that are not valid", () => {
  it.each([
    ["too short (9 digits)", "352528125"],
    ["too short (7 digits)", "5281255"],
    ["too long (11 digits, no leading 1)", "35252812550"],
    ["too long (12 digits)", "135252812550"],
    ["area code starting with 0", "(052) 528-1255"],
    ["area code starting with 1", "(152) 528-1255"],
    ["exchange starting with 0", "(352) 028-1255"],
    ["exchange starting with 1", "(352) 128-1255"],
    ["all zeros", "0000000000"],
    ["sequential digits", "1234567890"],
    ["empty", ""],
    ["whitespace only", "   "],
    ["punctuation only", "()-"],
    ["doubled plus sign", "++13525281255"],
    ["plus sign in the middle", "+1+3525281255"],
  ])("%s", (_label, raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });
});

describe("normalizeUsPhone: rejects well-shaped numbers in ranges that are not US area codes", () => {
  // These have ten digits with a 2-9 area code and exchange, so a simple
  // pattern check passes them. Only the library's numbering data rejects them.
  it.each([
    ["211 is a service code, never an area code", "(211) 528-1255"],
    ["411 is a service code, never an area code", "(411) 528-1255"],
    ["911 is a service code, never an area code", "(911) 528-1255"],
    ["999: codes with 9 as the middle digit are reserved", "(999) 528-1255"],
    ["292: codes with 9 as the middle digit are reserved", "(292) 528-1255"],
    ["+1 format with a service code", "+1 911 528 1255"],
  ])("%s", (_label, raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });
});

describe("normalizeUsPhone: rejects numbers outside the United States", () => {
  it.each([
    ["Canada (Toronto 416), national format", "416-555-0123"],
    ["Canada (Vancouver 604), +1 format", "+1 604 555 0199"],
    ["Jamaica (876)", "(876) 555-0123"],
    ["Jamaica (876), +1 format", "+1 876 555 0123"],
    ["Bahamas (242)", "+1 242 555 0123"],
    ["Dominican Republic (809)", "809-555-0123"],
    ["Puerto Rico (787), a separate region from US", "787-555-0123"],
    ["Guam (671), a separate region from US", "(671) 555-0123"],
    ["United Kingdom", "+44 20 7946 0958"],
    ["Philippines", "+63 917 123 4567"],
    ["Mexico", "+52 55 1234 5678"],
    ["United Kingdom without a plus sign", "442079460958"],
  ])("%s", (_label, raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });
});

describe("normalizeUsPhone: rejects extensions", () => {
  it.each([
    "(352) 528-1255 ext. 5",
    "352-528-1255 ext 12",
    "352-528-1255 x123",
    "352-528-1255x123",
    "+1 352 528 1255;ext=12",
    "352-528-1255,,5",
    "352-528-1255 #5",
  ])("%j", (raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });
});

describe("normalizeUsPhone: rejects text around or inside a number", () => {
  it.each([
    "Call me at 352-528-1255",
    "352-528-1255 after 5pm",
    "my number: (352) 528-1255",
    "352-528-1255 or 352-528-1256",
    "1-800-FLOWERS",
    "352-JAN-1255",
    "<b>352-528-1255</b>",
    "３５２５２８１２５５", // full-width digits
    "352\u00002528\u00001255",
  ])("%j", (raw) => {
    expect(normalizeUsPhone(raw)).toBeNull();
  });

  it("rejects a very long input without throwing", () => {
    expect(normalizeUsPhone("3".repeat(10_000))).toBeNull();
    expect(normalizeUsPhone(`${" ".repeat(5_000)}3525281255`)).toBe("+13525281255");
  });
});

describe("normalizeUsPhone: output format", () => {
  it("is always +1 followed by ten digits", () => {
    for (const raw of ["3525281255", "(415) 555-2671", "1-352-528-1255"]) {
      expect(normalizeUsPhone(raw)).toMatch(/^\+1[2-9][0-9]{2}[2-9][0-9]{6}$/);
    }
  });

  it("is deterministic", () => {
    expect(normalizeUsPhone("(352) 528-1255")).toBe(normalizeUsPhone("(352) 528-1255"));
  });
});
