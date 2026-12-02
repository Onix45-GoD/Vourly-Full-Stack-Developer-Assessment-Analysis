import { BUSINESS } from "@/lib/business";

export function BusinessContact() {
  return (
    <section
      aria-labelledby="contact-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-sm sm:p-6"
    >
      <h2 id="contact-heading" className="font-heading text-2xl font-bold">
        Prefer to call?
      </h2>
      <p className="mt-2 text-muted">
        We are glad to take your delivery request by phone.
      </p>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <address className="not-italic">
          <span className="block font-semibold">{BUSINESS.name}</span>
          {BUSINESS.addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </address>
        <a
          href={BUSINESS.phoneHref}
          className="inline-flex min-h-12 items-center justify-center rounded-md bg-forest px-5 text-base font-semibold text-white transition-colors hover:bg-forest-deep"
        >
          Call {BUSINESS.phoneDisplay}
        </a>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="on-dark mt-12 bg-bark-deep text-cream">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:justify-between sm:px-6">
        <div>
          <p className="font-heading text-base font-bold">{BUSINESS.name}</p>
          <p className="mt-1 max-w-xs text-cream/80">{BUSINESS.tagline}</p>
        </div>
        <address className="not-italic sm:text-right">
          {BUSINESS.addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <a
            href={BUSINESS.phoneHref}
            className="mt-1 inline-block font-semibold underline underline-offset-2"
          >
            {BUSINESS.phoneDisplay}
          </a>
        </address>
      </div>
    </footer>
  );
}
