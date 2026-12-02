import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DeliveryPreview } from "@/components/delivery-preview";
import { DeliveryRequestForm } from "@/components/delivery-request-form";
import { DeliveryZoneInformation } from "@/components/delivery-zone-information";
import { BusinessContact, SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getDeliveryPreview } from "@/lib/delivery/preview";

// These tests render components to an HTML string on the server renderer.
// They check structure and wording. They do not simulate typing or clicking;
// that was checked in a real browser and is described in docs/progress.md.

const TEL_LINK = 'href="tel:+13525281255"';

function previewHtml(zipCode: string, baleType: string, baleCount: string): string {
  return renderToStaticMarkup(
    <DeliveryPreview preview={getDeliveryPreview({ zipCode, baleType, baleCount })} />,
  );
}

/** Text content only, with tags removed and HTML entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

describe("DeliveryPreview", () => {
  it("announces changes politely", () => {
    expect(previewHtml("", "", "")).toContain('aria-live="polite"');
  });

  it("lists what is still needed when the fields are empty", () => {
    const text = textOf(previewHtml("", "", ""));
    expect(text).toContain("A 5-digit ZIP code");
    expect(text).toContain("A bale type");
    expect(text).toContain("The number of bales");
    expect(text).not.toMatch(/eligible|fee:/i);
  });

  it("lists only the field that is still missing", () => {
    const text = textOf(previewHtml("32696", "3-string", ""));
    expect(text).toContain("The number of bales");
    expect(text).not.toContain("A 5-digit ZIP code");
    expect(text).not.toContain("A bale type");
  });

  it("eligible: shows zone, fee, minimum and status, and says it is not a confirmation", () => {
    const text = textOf(previewHtml("32696", "3-string", "12"));
    expect(text).toContain("Eligible for delivery");
    expect(text).toContain("Zone 1 delivery fee: $40.");
    expect(text).toContain("Delivery zone Zone 1");
    expect(text).toContain("Delivery fee $40");
    expect(text).toContain("Minimum order 10 bales (3-string)");
    expect(text).toContain("Your order 12 bales (3-string)");
    expect(text).toContain("you can send a delivery request");
    expect(text).toContain("not a delivery confirmation");
  });

  it("below minimum: shows zone, fee, minimum, current quantity and the exact shortfall", () => {
    const text = textOf(previewHtml("34470", "2-string", "15"));
    expect(text).toContain("Below the minimum order");
    expect(text).toContain(
      "Zone 2 delivery ($55) needs at least 40 two-string bales. Add 25 more bales to qualify.",
    );
    expect(text).toContain("Delivery zone Zone 2");
    expect(text).toContain("Delivery fee $55");
    expect(text).toContain("Minimum order 40 bales (2-string)");
    expect(text).toContain("Your order 15 bales (2-string)");
    expect(text).toContain("Additional bales needed 25");
    expect(text).not.toContain("you can send a delivery request");
  });

  it("uses the singular for an order of one bale", () => {
    expect(textOf(previewHtml("32696", "3-string", "1"))).toContain("Your order 1 bale (3-string)");
  });

  it("custom quote: exact wording with a clickable phone number", () => {
    const html = previewHtml("32601", "3-string", "5");
    expect(textOf(html)).toContain("Call for a custom quote: (352) 528-1255");
    expect(html).toContain(TEL_LINK);
    expect(textOf(html)).not.toMatch(/\$|Minimum order|Delivery fee/);
  });

  it("unsupported ZIP: approved wording with a clickable phone number", () => {
    const html = previewHtml("00501", "2-string", "20");
    expect(textOf(html)).toContain(
      "We don't have a delivery distance for ZIP 00501. Call for a quote: (352) 528-1255",
    );
    expect(html).toContain(TEL_LINK);
    expect(textOf(html)).not.toMatch(/\$|Zone \d|Minimum order/);
  });

  it.each([
    ["32696", "3.0"],
    ["32621", "25.0"],
    ["32669", "25.1"],
    ["34470", "40.0"],
    ["32601", "40.1"],
  ])("never shows the synthetic mileage for ZIP %s", (zipCode, miles) => {
    const text = textOf(previewHtml(zipCode, "3-string", "30"));
    expect(text).not.toMatch(/\bmiles?\b/i);
    expect(text).not.toContain(miles);
  });

  it("gives every status a text label, so meaning does not depend on colour", () => {
    expect(textOf(previewHtml("32696", "3-string", "12"))).toContain("Eligible for delivery");
    expect(textOf(previewHtml("32696", "3-string", "2"))).toContain("Below the minimum order");
    expect(textOf(previewHtml("32601", "3-string", "2"))).toContain("Custom quote");
    expect(textOf(previewHtml("99999", "3-string", "2"))).toContain("Call for a quote");
  });
});

describe("DeliveryRequestForm, as first rendered", () => {
  const html = renderToStaticMarkup(<DeliveryRequestForm />);
  const inputNames = [...html.matchAll(/<input[^>]*\sname="([^"]+)"/g)].map((match) => match[1]);

  it("has exactly the five customer fields and no others", () => {
    expect([...new Set(inputNames)].sort()).toStrictEqual([
      "baleCount",
      "baleType",
      "customerName",
      "phone",
      "zipCode",
    ]);
    expect(html).not.toMatch(/<(select|textarea)\b/);
    expect(html).not.toMatch(/type="(email|date|number|hidden)"/);
  });

  it("offers exactly the two bale types as radio buttons", () => {
    const radios = [...html.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((match) => match[0]);
    expect(radios).toHaveLength(2);
    expect(radios.some((radio) => radio.includes('value="2-string"'))).toBe(true);
    expect(radios.some((radio) => radio.includes('value="3-string"'))).toBe(true);
    expect(html).toContain("<fieldset>");
    expect(html).toContain("<legend");
  });

  it("labels every text input", () => {
    for (const id of ["customerName", "phone", "zipCode", "baleCount"]) {
      expect(html).toContain(`<label for="${id}"`);
      expect(html).toMatch(new RegExp(`<input[^>]*id="${id}"`));
    }
  });

  it("uses text inputs with the right keyboard and autofill hints", () => {
    // HTML attribute names are case-insensitive; React writes them in camelCase.
    const input = (id: string) =>
      (html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] ?? "").toLowerCase();
    expect(input("customername")).toBe("");
    expect(input("customerName")).toContain('autocomplete="name"');
    expect(input("customerName")).toContain('maxlength="100"');
    expect(input("phone")).toContain('type="tel"');
    expect(input("phone")).toContain('autocomplete="tel"');
    expect(input("zipCode")).toContain('type="text"');
    expect(input("zipCode")).toContain('inputmode="numeric"');
    expect(input("zipCode")).toContain('pattern="[0-9]{5}"');
    expect(input("zipCode")).toContain('autocomplete="postal-code"');
    expect(input("baleCount")).toContain('type="text"');
    expect(input("baleCount")).toContain('inputmode="numeric"');
    expect(input("baleCount")).toContain('pattern="[0-9]{1,10}"');
    // Length limits on these two are enforced in code, after cleaning pasted
    // text; a maxlength attribute would cut the text first. See the component.
    expect(input("zipCode")).not.toContain("maxlength");
    expect(input("baleCount")).not.toContain("maxlength");
    for (const id of ["customerName", "phone", "zipCode", "baleCount"]) {
      expect(input(id)).toContain("required");
    }
  });

  it("keeps the submit button disabled and explains why", () => {
    const button = html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? "";
    expect(button).toContain("disabled");
    expect(textOf(html)).toContain(
      "Request submission will be enabled after database integration.",
    );
  });

  it("has no action, so nothing can be sent anywhere yet", () => {
    const form = html.match(/<form[^>]*>/)?.[0] ?? "";
    expect(form).not.toMatch(/\saction=/);
    expect(textOf(html)).not.toMatch(/thank you|request received|submitted/i);
  });

  it("starts with the preview waiting for input", () => {
    expect(textOf(html)).toContain("To see your delivery fee, we still need:");
  });

  it("puts the estimate before the send button in reading order", () => {
    const estimate = html.indexOf("Delivery estimate");
    const sendButton = html.indexOf("Send delivery request");
    const lastField = html.indexOf('id="baleCount"');
    expect(lastField).toBeGreaterThan(-1);
    expect(estimate).toBeGreaterThan(lastField);
    expect(sendButton).toBeGreaterThan(estimate);
  });
});

describe("static sections", () => {
  it("zone information matches the delivery rules", () => {
    const text = textOf(renderToStaticMarkup(<DeliveryZoneInformation />));
    // The figures in this copy are checked against the rules engine's answers.
    const zone1 = getDeliveryPreview({ zipCode: "32696", baleType: "3-string", baleCount: "1" });
    const zone2 = getDeliveryPreview({ zipCode: "34470", baleType: "2-string", baleCount: "1" });
    expect(zone1).toMatchObject({ result: { deliveryFeeCents: 4000, minimumBales: 10 } });
    expect(zone2).toMatchObject({ result: { deliveryFeeCents: 5500, minimumBales: 40 } });

    expect(text).toContain("Zone 1 0 to 25 road miles $40 delivery fee");
    expect(text).toContain("10 three-string bales");
    expect(text).toContain("15 two-string bales");
    expect(text).toContain("Zone 2 Over 25, up to 40 road miles $55 delivery fee");
    expect(text).toContain("25 three-string bales");
    expect(text).toContain("40 two-string bales");
    expect(text).toContain("Beyond 40 miles");
    expect(text).toContain("Custom quote");
    expect(text).toContain("(352) 528-1255");
  });

  it("does not mention out-of-scope services", () => {
    const page = textOf(
      renderToStaticMarkup(
        <>
          <SiteHeader />
          <DeliveryZoneInformation />
          <DeliveryRequestForm />
          <BusinessContact />
          <SiteFooter />
        </>,
      ),
    );
    expect(page).not.toMatch(/container|free delivery|pay online|schedule|track your|account|login|email/i);
  });

  it.each([
    ["header", <SiteHeader key="h" />],
    ["zone information", <DeliveryZoneInformation key="z" />],
    ["contact section", <BusinessContact key="c" />],
    ["footer", <SiteFooter key="f" />],
  ])("%s links the phone number with tel:", (_label, element) => {
    const html = renderToStaticMarkup(element);
    expect(html).toContain(TEL_LINK);
    expect(textOf(html)).toContain("(352) 528-1255");
  });

  it("contact section and footer show the business name and address", () => {
    for (const element of [<BusinessContact key="c" />, <SiteFooter key="f" />]) {
      const text = textOf(renderToStaticMarkup(element));
      expect(text).toContain("Farmers Direct Hay & Feed LLC");
      expect(text).toContain("21091 NE US Hwy 27");
      expect(text).toContain("Williston, FL 32696");
    }
  });
});
