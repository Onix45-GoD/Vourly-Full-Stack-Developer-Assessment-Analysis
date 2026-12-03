import { BUSINESS } from "@/lib/business";

/**
 * Static explanation of the delivery zones. This is display copy only; the
 * numbers are enforced by `lib/delivery/rules.ts`.
 */
export function DeliveryZoneInformation() {
  return (
    <section aria-labelledby="zones-heading">
      <h2 id="zones-heading" className="font-heading text-2xl font-bold">
        Delivery zones
      </h2>
      <p className="mt-2 max-w-2xl text-muted">
        Zones are measured in road miles from our Williston store. Minimums
        apply to one bale type per request.
      </p>

      <ul className="mt-5 grid gap-4 md:grid-cols-3">
        <ZoneCard
          name="Zone 1"
          distance="0 to 25 road miles"
          fee="$40"
          feeLabel="delivery fee"
          minimums={["10 three-string bales", "15 two-string bales"]}
        />
        <ZoneCard
          name="Zone 2"
          distance="Over 25, up to 40 road miles"
          fee="$55"
          feeLabel="delivery fee"
          minimums={["25 three-string bales", "40 two-string bales"]}
        />
        <li className="rounded-lg border border-line bg-cream-soft p-5">
          <h3 className="font-heading text-lg font-bold">Beyond 40 miles</h3>
          <p className="mt-1 text-sm text-muted">Over 40 road miles</p>
          <p className="mt-4 font-heading text-2xl font-bold">Custom quote</p>
          <p className="mt-3 text-sm">
            Call{" "}
            <a
              href={BUSINESS.phoneHref}
              className="font-semibold text-forest-deep underline underline-offset-2"
            >
              {BUSINESS.phoneDisplay}
            </a>{" "}
            and we will quote your delivery.
          </p>
        </li>
      </ul>
    </section>
  );
}

function ZoneCard({
  name,
  distance,
  fee,
  feeLabel,
  minimums,
}: {
  name: string;
  distance: string;
  fee: string;
  feeLabel: string;
  minimums: string[];
}) {
  return (
    <li className="rounded-lg border border-line bg-surface p-5 shadow-sm">
      <h3 className="font-heading text-lg font-bold">{name}</h3>
      <p className="mt-1 text-sm text-muted">{distance}</p>
      <p className="mt-4">
        <span className="font-heading text-3xl font-bold text-forest-deep">
          {fee}
        </span>{" "}
        <span className="text-sm text-muted">{feeLabel}</span>
      </p>
      <p className="mt-3 text-sm font-semibold">Minimum order</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
        {minimums.map((minimum) => (
          <li key={minimum}>{minimum}</li>
        ))}
      </ul>
    </li>
  );
}
