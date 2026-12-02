import { BUSINESS_PHONE_DISPLAY } from "./delivery/messages";

/** Public contact details for the store, as shown on its website and in the brief. */
export const BUSINESS = {
  name: "Farmers Direct Hay & Feed LLC",
  wordmarkPrimary: "Farmers Direct",
  wordmarkSecondary: "Hay & Feed LLC",
  tagline: "Premium western hay and feed for the equestrian community.",
  addressLines: ["21091 NE US Hwy 27", "Williston, FL 32696"],
  phoneDisplay: BUSINESS_PHONE_DISPLAY,
  /** Dials the same number that is displayed. */
  phoneHref: "tel:+13525281255",
} as const;
