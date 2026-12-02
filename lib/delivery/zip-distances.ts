/**
 * Road miles from the store for each supported ZIP code.
 *
 * These are the synthetic sample values from the assessment brief, not real
 * distances. Do not replace them with a map API. The SQL trigger in
 * supabase/migrations holds the same five values and must stay in step.
 */
const ZIP_DISTANCE_MILES: ReadonlyMap<string, number> = new Map([
  ["32696", 3.0],
  ["32621", 25.0],
  ["32669", 25.1],
  ["34470", 40.0],
  ["32601", 40.1],
]);

export const SUPPORTED_ZIP_CODES: readonly string[] = [
  ...ZIP_DISTANCE_MILES.keys(),
];

/**
 * Returns the road miles for a ZIP code, or `undefined` when the ZIP is not in
 * the list. It never guesses. A Map is used so names such as "constructor"
 * cannot match an inherited object property.
 */
export function lookupDistanceMiles(zipCode: string): number | undefined {
  return ZIP_DISTANCE_MILES.get(zipCode);
}
