import { describe, expect, it } from "vitest";
import {
  SUPPORTED_ZIP_CODES,
  lookupDistanceMiles,
} from "@/lib/delivery/zip-distances";

describe("ZIP distance fixtures", () => {
  it.each([
    ["32696", 3.0],
    ["32621", 25.0],
    ["32669", 25.1],
    ["34470", 40.0],
    ["32601", 40.1],
  ])("ZIP %s is %s road miles", (zipCode, expectedMiles) => {
    expect(lookupDistanceMiles(zipCode)).toBe(expectedMiles);
  });

  it("contains exactly the five ZIP codes from the brief", () => {
    expect([...SUPPORTED_ZIP_CODES].sort()).toStrictEqual([
      "32601",
      "32621",
      "32669",
      "32696",
      "34470",
    ]);
  });

  it.each(["99999", "00000", "32697", "", "3269", " 32696", "32696 ", "constructor", "toString", "__proto__", "hasOwnProperty"])(
    "returns undefined for the unlisted value %j",
    (zipCode) => {
      expect(lookupDistanceMiles(zipCode)).toBeUndefined();
    },
  );
});
