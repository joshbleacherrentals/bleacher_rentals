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
    expect(html).not.toContain("checked");
  });

  it("renders a ticked checkbox when checked is true", () => {
    expect(render(true)).toContain("checked");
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
