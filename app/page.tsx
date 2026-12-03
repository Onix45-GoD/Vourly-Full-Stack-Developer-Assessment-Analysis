import { DeliveryRequestForm } from "@/components/delivery-request-form";
import { submitDeliveryRequestAction } from "./actions";
import { DeliveryZoneInformation } from "@/components/delivery-zone-information";
import { BusinessContact, SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-line bg-cream-soft">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <h1 className="font-heading text-3xl font-bold sm:text-4xl">
              Request Hay Delivery
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-muted">
              Enter your ZIP code, bale type and quantity to see the delivery
              fee and minimum order for your area.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
          <DeliveryZoneInformation />
          <DeliveryRequestForm action={submitDeliveryRequestAction} />
          <BusinessContact />
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
