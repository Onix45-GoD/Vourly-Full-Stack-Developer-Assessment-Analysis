/**
 * Formats integer cents as US dollars for display: 4000 -> "$40",
 * 4050 -> "$40.50". Whole-dollar amounts are shown without decimals.
 */
export function formatCentsAsDollars(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new RangeError(
      `Amount must be a whole number of cents, zero or more; received ${cents}.`,
    );
  }

  const isWholeDollars = cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: isWholeDollars ? 0 : 2,
    maximumFractionDigits: isWholeDollars ? 0 : 2,
  }).format(cents / 100);
}
