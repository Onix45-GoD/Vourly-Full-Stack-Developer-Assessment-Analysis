import { describe, expect, it } from "vitest";
import { formatCentsAsDollars } from "@/lib/delivery/currency";

describe("formatCentsAsDollars", () => {
  it.each([
    [4000, "$40"],
    [5500, "$55"],
    [0, "$0"],
    [100, "$1"],
    [4050, "$40.50"],
    [4005, "$40.05"],
    [1, "$0.01"],
    [123456700, "$1,234,567"],
  ])("%i cents is %s", (cents, expected) => {
    expect(formatCentsAsDollars(cents)).toBe(expected);
  });

  it.each([-1, -4000, 40.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects the invalid amount %s",
    (cents) => {
      expect(() => formatCentsAsDollars(cents)).toThrow(RangeError);
    },
  );
});
