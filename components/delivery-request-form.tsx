"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { NO_RESPONSE_MESSAGE } from "@/lib/delivery-requests/messages";
import {
  IDLE_SUBMISSION,
  type SubmissionState,
} from "@/lib/delivery-requests/types";
import { getDeliveryPreview } from "@/lib/delivery/preview";
import { BALE_TYPES, type BaleType } from "@/lib/delivery/types";
import { DeliveryPreview, PhoneLinkedText } from "./delivery-preview";
import { TextField } from "./text-field";

// This file must not import lib/validation or lib/delivery-requests/submit.
// Those pull in the phone number library (about 150 KB), which is meant to run
// on the server only. Only types are imported from lib/delivery-requests.
// The checks below are light hints for the customer; the server is the
// authority on whether a request is valid.

/** The Server Action, passed in by the page so this component can be tested without it. */
export type SubmitDeliveryRequest = (
  previous: SubmissionState,
  formData: FormData,
) => Promise<SubmissionState>;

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

const NO_FIELDS: ReadonlySet<keyof FormFields> = new Set();

export function DeliveryRequestForm({ action }: { action: SubmitDeliveryRequest }) {
  // "Start another request" remounts the form, which clears both the typed
  // values and the result of the previous submission.
  const [attempt, setAttempt] = useState(0);
  return (
    <RequestForm
      key={attempt}
      action={action}
      onStartOver={() => setAttempt((current) => current + 1)}
    />
  );
}

function RequestForm({
  action,
  onStartOver,
}: {
  action: SubmitDeliveryRequest;
  onStartOver: () => void;
}) {
  // True from the moment a submission starts until its answer arrives. The
  // button's disabled state only changes on the next render, so without this a
  // fast double click would send the request twice and store it twice.
  const sending = useRef(false);

  async function send(
    previous: SubmissionState,
    formData: FormData,
  ): Promise<SubmissionState> {
    try {
      return await action(previous, formData);
    } catch {
      // No answer from the server, for example the connection dropped.
      return { status: "error", message: NO_RESPONSE_MESSAGE };
    } finally {
      sending.current = false;
    }
  }

  const [submission, formAction, pending] = useActionState(send, IDLE_SUBMISSION);
  const [fields, setFields] = useState<FormFields>(EMPTY_FORM);
  // A field shows its hint only after the customer has left it once.
  const [visited, setVisited] = useState<Partial<Record<TextFieldName, boolean>>>({});
  // A message from the server stays under its field until that field is edited.
  const [edited, setEdited] = useState<{
    since: SubmissionState;
    fields: ReadonlySet<keyof FormFields>;
  }>({ since: submission, fields: NO_FIELDS });
  const editedFields = edited.since === submission ? edited.fields : NO_FIELDS;

  // After a submission, move focus to its outcome so it is seen and announced.
  const outcomeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (submission.status !== "idle") outcomeRef.current?.focus();
  }, [submission]);

  const preview = getDeliveryPreview(fields);
  const baleCountUsable =
    preview.status === "ready" || !preview.needs.includes("baleCount");

  function update(field: keyof FormFields, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
    setEdited((current) => ({
      since: submission,
      fields: new Set([
        ...(current.since === submission ? current.fields : NO_FIELDS),
        field,
      ]),
    }));
  }

  /** The server's message for a field, until the customer changes that field. */
  function serverError(field: keyof FormFields): string | undefined {
    if (submission.status !== "invalid" || editedFields.has(field)) return undefined;
    return submission.fieldErrors[field];
  }

  function textFieldProps(field: TextFieldName) {
    return {
      id: field,
      name: field,
      value: fields[field],
      required: true,
      error:
        serverError(field) ??
        (visited[field] ? fieldHint(field, fields, baleCountUsable) : undefined),
      onBlur: () => setVisited((current) => ({ ...current, [field]: true })),
    };
  }

  if (submission.status === "saved") {
    return (
      <RequestReceived
        submission={submission}
        focusRef={outcomeRef}
        onStartOver={onStartOver}
      />
    );
  }

  const baleTypeError = serverError("baleType");

  // Source order is fields, estimate, send. On a phone that is the reading
  // order, so the estimate is seen before the send button. On wide screens the
  // estimate moves to a second column and stays in view while scrolling.
  //
  // The browser's own checks (required, pattern) run first. The Server Action
  // then validates everything again; it is the authority.
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (sending.current) event.preventDefault();
        else sending.current = true;
      }}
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
                    aria-describedby={
                      baleTypeError ? "baleType-hint baleType-error" : "baleType-hint"
                    }
                    onChange={() => update("baleType", baleType)}
                    className="size-5 shrink-0 accent-forest"
                  />
                  <span className="font-semibold">
                    {BALE_TYPE_LABELS[baleType]}
                  </span>
                </label>
              ))}
            </div>
            {baleTypeError ? (
              <p id="baleType-error" className="mt-2 text-sm font-semibold text-danger">
                {baleTypeError}
              </p>
            ) : null}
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

      <div className={`${CARD} lg:col-start-1 lg:row-start-2`}>
        {submission.status === "invalid" || submission.status === "error" ? (
          <SubmissionProblem submission={submission} focusRef={outcomeRef} />
        ) : null}

        <button
          type="submit"
          disabled={pending}
          aria-describedby="submission-notice"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-forest px-5 text-base font-semibold text-white transition-colors hover:bg-forest-deep disabled:cursor-not-allowed disabled:bg-muted sm:w-auto"
        >
          {pending ? "Sending your request…" : "Send delivery request"}
        </button>
        <p id="submission-notice" className="mt-3 text-sm text-muted">
          Sending a request does not confirm a delivery. We will call you to
          confirm your request before dispatch.
        </p>
      </div>
    </form>
  );
}

const RECEIVED_NOTE: Record<
  Extract<SubmissionState, { status: "saved" }>["result"]["outcome"],
  string
> = {
  eligible:
    "This is not a delivery confirmation. We will call you to confirm your request before dispatch.",
  below_minimum:
    "This order is below the minimum, so it does not qualify for delivery yet. We will call you about your request.",
  custom_quote:
    "Delivery to this ZIP code needs a custom quote. This is not a delivery confirmation.",
  unsupported_zip:
    "We need to work out a quote for this ZIP code. This is not a delivery confirmation.",
};

/** Shown above the send button when a request was not saved. */
export function SubmissionProblem({
  submission,
  focusRef,
}: {
  submission: Extract<SubmissionState, { status: "invalid" | "error" }>;
  focusRef?: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={focusRef}
      tabIndex={-1}
      role="alert"
      className="mb-4 rounded-md border-2 border-danger bg-surface p-3 text-sm font-semibold text-danger"
    >
      {submission.status === "error" ? (
        <p>
          <PhoneLinkedText text={submission.message} />
        </p>
      ) : (
        <>
          <p>Your request was not sent. Please check the form and try again.</p>
          {submission.formError ? <p className="mt-1">{submission.formError}</p> : null}
        </>
      )}
    </div>
  );
}

/** Shown in place of the form once a request has been saved. */
export function RequestReceived({
  submission,
  focusRef,
  onStartOver,
}: {
  submission: Extract<SubmissionState, { status: "saved" }>;
  focusRef?: React.RefObject<HTMLDivElement | null>;
  onStartOver: () => void;
}) {
  const { input, result, message } = submission;
  const bales = `${input.baleCount.toLocaleString("en-US")} ${input.baleCount === 1 ? "bale" : "bales"} (${input.baleType})`;

  return (
    <section aria-labelledby="received-heading" className={CARD}>
      <div ref={focusRef} tabIndex={-1} role="status" className="outline-none">
        <h2 id="received-heading" className="font-heading text-2xl font-bold">
          We received your request
        </h2>
        <p className="mt-3 font-heading text-xl font-bold">
          <PhoneLinkedText text={message} />
        </p>
        <p className="mt-3">
          Your request: {bales}, delivery ZIP code {input.zipCode}.
        </p>
        <p className="mt-3">{RECEIVED_NOTE[result.outcome]}</p>
      </div>
      <button
        type="button"
        onClick={onStartOver}
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-md border-2 border-forest bg-surface px-5 text-base font-semibold text-forest-deep transition-colors hover:bg-forest-soft sm:w-auto"
      >
        Start another request
      </button>
    </section>
  );
}
