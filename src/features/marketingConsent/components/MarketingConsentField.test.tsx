import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MarketingConsentField } from "./MarketingConsentField";

const render = (checked: boolean) =>
  renderToStaticMarkup(
    <MarketingConsentField
      checked={checked}
      onChange={() => {}}
      label="Yes, send me tips."
      senderLine="Bleacher Rentals · bleacherrentals.com"
    />,
  );

describe("MarketingConsentField", () => {
  it("renders an unticked checkbox when checked is false", () => {
    const html = render(false);
    expect(html).toContain('type="checkbox"');
    // The styling classes contain the word "checked" (checked:bg-…), so look for the attribute.
    expect(html).not.toContain('checked=""');
  });

  it("renders a ticked checkbox when checked is true", () => {
    expect(render(true)).toContain('checked=""');
  });

  it("keeps the box, its label and the sender line inside one clickable label card", () => {
    const html = render(false);
    expect(html).toMatch(/<label[^>]*for="[^"]+"/);
    expect(html).toContain('aria-hidden="true"');
  });

  it("always shows the label and the sender line in the same block", () => {
    const html = render(false);
    expect(html).toContain("Yes, send me tips.");
    expect(html).toContain("Bleacher Rentals · bleacherrentals.com");
    expect(html.match(/data-testid="marketing-consent"/g)).toHaveLength(1);
    expect(html.indexOf("marketing-consent-sender")).toBeGreaterThan(
      html.indexOf("marketing-consent-checkbox"),
    );
  });
});
