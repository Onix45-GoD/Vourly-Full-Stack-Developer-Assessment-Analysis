# Requirements

Source: the Vourly developer test brief, "Hay Delivery Request". The brief is the authority. The business website (https://farmersdirecthay.com/delivery) was read for context only.

## What to build

A customer requests hay delivery and sees their delivery fee, or why their order does not qualify yet. Requests are saved in Supabase.

## Form

| Field | Rule |
|---|---|
| Name | Required, 1 to 100 characters after trimming |
| Phone | Required, a valid US phone number |
| ZIP code | Required, exactly 5 digits |
| Bale type | `2-string` or `3-string` |
| Number of bales | Required, whole number, 1 to 2,147,483,647 |

## Delivery rules

| Zone | Road miles from the store | Fee | Minimum order |
|---|---|---|---|
| Zone 1 | 0 up to and including 25.0 | $40 | 10 three-string or 15 two-string |
| Zone 2 | Over 25.0 up to and including 40.0 | $55 | 25 three-string or 40 two-string |
| Custom | Over 40.0 | Show `Call for a custom quote: (352) 528-1255` | None |

- Below the zone minimum: tell the customer how many more bales they need.
- ZIP not in the list: show `We don't have a delivery distance for ZIP [ZIP]. Call for a quote: (352) 528-1255`. Never invent a distance.
- One bale type per request. Bale types are not combined to reach a minimum.

## Sample ZIP data (hardcoded, synthetic)

| ZIP | Road miles | Expected zone |
|---|---|---|
| 32696 | 3.0 | Zone 1 |
| 32621 | 25.0 | Zone 1 |
| 32669 | 25.1 | Zone 2 |
| 34470 | 40.0 | Zone 2 |
| 32601 | 40.1 | Custom |

These are test values, not real distances. No map API is used.

## Traceability

| ID | Requirement | Implementation | Verification |
|---|---|---|---|
| FR-1 | Name required | Server validation | Unit test |
| FR-2 | Valid US phone | `libphonenumber-js`, stored as `+1XXXXXXXXXX` | Unit tests |
| FR-3 | ZIP is 5 digits | Server validation, kept as text | Unit tests |
| FR-4 | Bale type is one of two values | Server validation | Unit test |
| FR-5 | Bales is a whole number, 1 or more | Digits-only parse, integer range | Unit tests |
| FR-6 | Show the fee, or why the order does not qualify | Result panel from the server outcome | Manual run of each fixture |
| FR-7 | Save every valid submission | Server Action insert | Integration test |
| FR-8 | Outcome distinguishes four states | `outcome` column set by trigger | Integration test |
| FR-9 | Never imply a confirmed delivery | Message copy | Copy review |
| FR-10 | Invalid input is never saved | Validation before any insert | Unit test with mocked client |
| BR-1 | Zone 1 rules | `evaluateDelivery()` | Unit tests at 3.0 and 25.0 |
| BR-2 | Zone 2 rules | `evaluateDelivery()` | Unit tests at 25.1 and 40.0 |
| BR-3 | Custom quote over 40.0, exact message | `evaluateDelivery()`, message constant | Unit test at 40.1 |
| BR-4 | Below minimum: how many more bales | `additionalBales` | Unit tests |
| BR-5 | Unsupported ZIP message | Lookup miss | Unit test |
| BR-6 | Five hardcoded ZIP distances | One constants module | Table-driven unit test |
| BR-7 | One bale type per request | Single field | By design |
| SEC-1 | RLS on; public can insert | Migration | Integration test |
| SEC-2 | Only staff can read | RLS select policy on `app_metadata.role` | Integration test with three identities |
| SEC-3 | Validate on the server | Server Action | Unit tests |
| SEC-4 | No secrets in the repo; `.env.example` | `.gitignore`, placeholders | Unit test, repo search |
| SEC-5 | Callers cannot fabricate calculated values | Trigger plus column-level insert grant | Integration test |
| NFR-1 | Next.js App Router, TypeScript | Strict TypeScript | Type-check, build |
| NFR-2 | Works well on a phone | Single-column layout | Manual check at 360px |
| NFR-3 | Short `CLAUDE.md` | `CLAUDE.md` | Review |
| NFR-4 | README explains how to run | `README.md` | Clean-clone run |
| TEST-1 | Automated tests for zone and minimum rules | Vitest | `npm test` |

## Out of scope

Staff dashboard, customer accounts, payments, map APIs or real distances, mixed bale types, delivery scheduling, notifications, rate limiting and captcha, de-duplication. Deployment is optional.
