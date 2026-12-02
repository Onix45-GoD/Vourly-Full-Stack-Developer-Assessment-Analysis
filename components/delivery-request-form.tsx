"use client";

import { useState } from "react";
import { getDeliveryPreview } from "@/lib/delivery/preview";
import { BALE_TYPES, type BaleType } from "@/lib/delivery/types";
import { DeliveryPreview } from "./delivery-preview";
import { TextField } from "./text-field";

// This file must not import lib/validation. That module pulls in the phone
// number library (about 150 KB), which is meant to run on the server only.
// The checks below are light hints for the customer; the server is the
// authority on whether a request is valid.

type FormFields = {
  customerName: string;
  phone: string;
  zipCode: string;
  baleType: string;
  baleCount: string;
};

type TextFieldName = Exclude<keyof FormFields, "baleType">;

const EMPTY_FORM: FormFields = {
  customerName: "",
  phone: "",
  zipCode: "",
  baleType: "",
  baleCount: "",
};

const BALE_TYPE_LABELS: Record<BaleType, string> = {
  "2-string": "2-string bales",
  "3-string": "3-string bales",
};

const ZIP_LENGTH = 5;

/**
 * ZIP: keep the first five ASCII digits. Dropping spaces or a ZIP+4 suffix
 * from pasted text cannot change which ZIP was meant.
 *
 * The length limit is applied here, after cleaning, and not with a `maxLength`
 * attribute: the browser applies `maxLength` first, so a pasted " 32696"
 * would be cut to " 3269" before the space could be removed.
 */
function cleanZipCode(value: string): string {
  return value.replace(/[^0-9]/g, "").slice(0, ZIP_LENGTH);
}

/**
 * Bale count: accept an edit only when the whole value is at most ten ASCII
 * digits (2,147,483,647 has ten). Anything else is refused and the field keeps
 * its previous value. Characters are never stripped, because that could turn a
 * pasted "1.5" into 15 and silently change the quantity.
 */
function isAcceptableBaleCountEdit(value: string): boolean {
  return /^[0-9]{0,10}$/.test(value);
}

/** A light hint for one text field, or undefined when it looks fine. */
function fieldHint(
  field: TextFieldName,
  fields: FormFields,
  baleCountUsable: boolean,
): string | undefined {
  switch (field) {
    case "customerName":
      return fields.customerName.trim() === "" ? "Enter your name." : undefined;
    case "phone":
      if (fields.phone.trim() === "") return "Enter your phone number.";
      return fields.phone.replace(/[^0-9]/g, "").length < 10
        ? "Enter a 10-digit US phone number, for example (352) 555-0123."
        : undefined;
    case "zipCode":
      if (fields.zipCode === "") return "Enter your ZIP code.";
      return fields.zipCode.length < ZIP_LENGTH
        ? "ZIP code must be exactly 5 digits."
        : undefined;
    case "baleCount":
      if (fields.baleCount === "") return "Enter the number of bales.";
      return baleCountUsable
        ? undefined
        : "Enter a whole number of bales, from 1 to 2,147,483,647.";
  }
}

const CARD = "rounded-lg border border-line bg-surface p-5 shadow-sm sm:p-6";

export function DeliveryRequestForm() {
  const [fields, setFields] = useState<FormFields>(EMPTY_FORM);
  // A field shows its hint only after the customer has left it once.
  const [visited, setVisited] = useState<Partial<Record<TextFieldName, boolean>>>({});

  const preview = getDeliveryPreview(fields);
  const baleCountUsable =
    preview.status === "ready" || !preview.needs.includes("baleCount");

  function update(field: keyof FormFields, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
  }

  function textFieldProps(field: TextFieldName) {
    return {
      id: field,
      name: field,
      value: fields[field],
      required: true,
      error: visited[field] ? fieldHint(field, fields, baleCountUsable) : undefined,
      onBlur: () => setVisited((current) => ({ ...current, [field]: true })),
    };
  }

  // Source order is fields, estimate, send. On a phone that is the reading
  // order, so the estimate is seen before the send button. On wide screens the
  // estimate moves to a second column and stays in view while scrolling.
  //
  // No action or submit handler yet: the Server Action is added in a later
  // stage. The submit button is disabled, so the form cannot be sent.
  return (
    <form
      aria-labelledby="form-heading"
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start lg:gap-x-8"
    >
      <div className={`${CARD} lg:col-start-1 lg:row-start-1`}>
        <h2 id="form-heading" className="font-heading text-2xl font-bold">
          Your delivery request
        </h2>
        <p className="mt-2 text-sm text-muted">All fields are required.</p>

        <div className="mt-5 space-y-5">
          <TextField
            {...textFieldProps("customerName")}
            label="Name"
            type="text"
            autoComplete="name"
            maxLength={100}
            onChange={(event) => update("customerName", event.target.value)}
          />

          <TextField
            {...textFieldProps("phone")}
            label="Phone number"
            hint="A US number we can call to confirm your request."
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(352) 555-0123"
            maxLength={32}
            onChange={(event) => update("phone", event.target.value)}
          />

          <TextField
            {...textFieldProps("zipCode")}
            label="Delivery ZIP code"
            hint="5 digits."
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            pattern="[0-9]{5}"
            onChange={(event) => update("zipCode", cleanZipCode(event.target.value))}
          />

          <fieldset>
            <legend className="text-sm font-semibold">Bale type</legend>
            <p id="baleType-hint" className="mt-1 text-sm text-muted">
              One bale type per request.
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {BALE_TYPES.map((baleType) => (
                <label
                  key={baleType}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-field-border bg-surface px-3 py-2 has-checked:border-2 has-checked:border-forest has-checked:bg-forest-soft"
                >
                  <input
                    type="radio"
                    name="baleType"
                    value={baleType}
                    required
                    checked={fields.baleType === baleType}
                    aria-describedby="baleType-hint"
                    onChange={() => update("baleType", baleType)}
                    className="size-5 shrink-0 accent-forest"
                  />
                  <span className="font-semibold">
                    {BALE_TYPE_LABELS[baleType]}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <TextField
            {...textFieldProps("baleCount")}
            label="Number of bales"
            hint="Whole bales, digits only."
            type="text"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]{1,10}"
            onChange={(event) => {
              if (isAcceptableBaleCountEdit(event.target.value)) {
                update("baleCount", event.target.value);
              }
            }}
          />
        </div>
      </div>

      <div className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <DeliveryPreview preview={preview} />
      </div>

      {/*
        TEMPORARY (remove in Stage 10, when the Server Action and database
        exist): the button is disabled and the notice below explains why.
        Nothing is submitted, stored or simulated in this stage.
      */}
      <div className={`${CARD} lg:col-start-1 lg:row-start-2`}>
        <button
          type="submit"
          disabled
          aria-describedby="submission-notice"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-forest px-5 text-base font-semibold text-white transition-colors hover:bg-forest-deep disabled:cursor-not-allowed disabled:bg-muted sm:w-auto"
        >
          Send delivery request
        </button>
        <p id="submission-notice" className="mt-3 text-sm text-muted">
          Request submission will be enabled after database integration.
        </p>
      </div>
    </form>
  );
}
