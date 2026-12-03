import type { ReactNode } from "react";
import { BUSINESS } from "@/lib/business";
import { formatCentsAsDollars } from "@/lib/delivery/currency";
import type {
  DeliveryPreview as DeliveryPreviewState,
  DeliveryPreviewField,
} from "@/lib/delivery/preview";
import type { FeeZone } from "@/lib/delivery/types";

const NEEDED_INPUT: Record<DeliveryPreviewField, string> = {
  zipCode: "A 5-digit ZIP code",
  baleType: "A bale type",
  baleCount: "The number of bales, as a whole number of 1 or more",
};

const ZONE_NAMES: Record<FeeZone, string> = {
  zone_1: "Zone 1",
  zone_2: "Zone 2",
};

/**
 * Shows the live delivery result. Presentation only: every number and sentence
 * comes from the preview state, which comes from the rules engine.
 *
 * The synthetic road-mile figures are deliberately not shown. The customer
 * sees the zone and fee, not a distance that looks like a real measurement.
 */
export function DeliveryPreview({ preview }: { preview: DeliveryPreviewState }) {
  return (
    <section
      aria-labelledby="preview-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-sm sm:p-6"
    >
      <h2 id="preview-heading" className="font-heading text-2xl font-bold">
        Delivery estimate
      </h2>
      {/* Announced politely when the result changes. */}
      <div aria-live="polite" aria-atomic="true" className="mt-4">
        {preview.status === "waiting" ? (
          <WaitingPreview needs={preview.needs} />
        ) : (
          <ReadyPreview preview={preview} />
        )}
      </div>
    </section>
  );
}

function WaitingPreview({ needs }: { needs: DeliveryPreviewField[] }) {
  return (
    <>
      <p className="text-muted">To see your delivery fee, we still need:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {needs.map((field) => (
          <li key={field}>{NEEDED_INPUT[field]}</li>
        ))}
      </ul>
    </>
  );
}

function ReadyPreview({
  preview,
}: {
  preview: Extract<DeliveryPreviewState, { status: "ready" }>;
}) {
  const { input, result, message } = preview;
  const order = `${input.baleCount.toLocaleString("en-US")} ${input.baleCount === 1 ? "bale" : "bales"} (${input.baleType})`;

  switch (result.outcome) {
    case "eligible":
      return (
        <>
          <StatusBadge tone="positive" icon={<CheckIcon />}>
            Eligible for delivery
          </StatusBadge>
          <p className="mt-3 font-heading text-xl font-bold">{message}</p>
          <dl className="mt-4 divide-y divide-line border-y border-line">
            <Detail term="Delivery zone">{ZONE_NAMES[result.zone]}</Detail>
            <Detail term="Delivery fee">
              {formatCentsAsDollars(result.deliveryFeeCents)}
            </Detail>
            <Detail term="Minimum order">
              {result.minimumBales} bales ({input.baleType})
            </Detail>
            <Detail term="Your order">{order}</Detail>
          </dl>
          <p className="mt-4">
            Your order meets the minimum, so you can send a delivery request.
          </p>
          <p className="mt-2 text-sm text-muted">
            This is an estimate, not a delivery confirmation. We will call you
            to confirm your request before dispatch.
          </p>
        </>
      );

    case "below_minimum":
      return (
        <>
          <StatusBadge tone="caution" icon={<AlertIcon />}>
            Below the minimum order
          </StatusBadge>
          <p className="mt-3 font-heading text-xl font-bold">{message}</p>
          <dl className="mt-4 divide-y divide-line border-y border-line">
            <Detail term="Delivery zone">{ZONE_NAMES[result.zone]}</Detail>
            <Detail term="Delivery fee">
              {formatCentsAsDollars(result.deliveryFeeCents)}
            </Detail>
            <Detail term="Minimum order">
              {result.minimumBales} bales ({input.baleType})
            </Detail>
            <Detail term="Your order">{order}</Detail>
            <Detail term="Additional bales needed">
              {result.additionalBales}
            </Detail>
          </dl>
        </>
      );

    case "custom_quote":
      return (
        <>
          <StatusBadge tone="neutral" icon={<PhoneIcon />}>
            Custom quote
          </StatusBadge>
          <p className="mt-3 font-heading text-xl font-bold">
            <PhoneLinkedText text={message} />
          </p>
        </>
      );

    case "unsupported_zip":
      return (
        <>
          <StatusBadge tone="neutral" icon={<PhoneIcon />}>
            Call for a quote
          </StatusBadge>
          <p className="mt-3 font-heading text-xl font-bold">
            <PhoneLinkedText text={message} />
          </p>
        </>
      );
  }
}

/** Renders a message, turning the store's phone number into a `tel:` link. */
export function PhoneLinkedText({ text }: { text: string }) {
  const parts = text.split(BUSINESS.phoneDisplay);
  return (
    <>
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? (
            <a
              href={BUSINESS.phoneHref}
              className="whitespace-nowrap text-forest-deep underline underline-offset-2"
            >
              {BUSINESS.phoneDisplay}
            </a>
          ) : null}
        </span>
      ))}
    </>
  );
}

const BADGE_TONES = {
  positive: "bg-forest-soft text-forest-deep border-forest",
  caution: "bg-notice-soft text-gold-deep border-gold-deep",
  neutral: "bg-cream-soft text-ink border-field-border",
} as const;

/** Status is carried by the icon and the words, not by colour alone. */
function StatusBadge({
  tone,
  icon,
  children,
}: {
  tone: keyof typeof BADGE_TONES;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <p
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-semibold ${BADGE_TONES[tone]}`}
    >
      {icon}
      {children}
    </p>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

const ICON_PROPS = {
  "aria-hidden": true,
  viewBox: "0 0 20 20",
  fill: "currentColor",
  className: "size-4 shrink-0",
} as const;

function CheckIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h1.148a1.5 1.5 0 0 1 1.465 1.175l.716 3.223a1.5 1.5 0 0 1-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 0 0 6.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 0 1 1.767-1.052l3.223.716A1.5 1.5 0 0 1 18 15.352V16.5a1.5 1.5 0 0 1-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 0 1 2.43 8.326 13.019 13.019 0 0 1 2 5V3.5Z" />
    </svg>
  );
}
