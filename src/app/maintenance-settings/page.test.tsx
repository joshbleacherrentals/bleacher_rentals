import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import MaintenanceSettingsPage from "./page";
import MaintenanceSettingsLayout from "./layout";

describe("the Maintenance Settings page", () => {
  it("shows its title and nothing else yet", () => {
    const html = renderToStaticMarkup(<MaintenanceSettingsPage />);
    expect(html).toContain("Maintenance Settings");
    expect(html).toContain("<h1");
    // Empty for now: no buttons, inputs or links.
    expect(html).not.toMatch(/<(button|input|select|textarea|a)[\s>]/);
  });

  it("is wrapped in the same padded layout as the other Configuration pages", () => {
    const html = renderToStaticMarkup(
      <MaintenanceSettingsLayout>
        <span>child</span>
      </MaintenanceSettingsLayout>,
    );
    expect(html).toContain('class="p-4"');
    expect(html).toContain("child");
  });
});
