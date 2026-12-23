import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TemplateOfficePicker, type TemplateOfficePickerProps } from "./TemplateOfficePicker";

// No DOM test environment in this repo: the picker is rendered to markup.
const render = (over: Partial<TemplateOfficePickerProps> = {}) =>
  renderToStaticMarkup(
    <TemplateOfficePicker
      choice={{
        options: [
          { id: "main", name: "Bleacher Rentals" },
          { id: "fl", name: "Florida" },
        ],
        selectedId: "main",
      }}
      pendingId={null}
      loading={false}
      error={null}
      onPick={vi.fn()}
      onConfirm={vi.fn()}
      onKeep={vi.fn()}
      {...over}
    />,
  );

describe("TemplateOfficePicker", () => {
  it("lists the offices with the used one selected and asks nothing", () => {
    const html = render();
    expect(html).toMatch(/<option value="main" selected="">Bleacher Rentals<\/option>/);
    expect(html).toContain(">Florida</option>");
    expect(html).not.toContain("Replace");
  });

  it("asks before replacing the person's changes", () => {
    const html = render({ pendingId: "fl" });
    expect(html).toMatch(/<option value="fl" selected="">/);
    expect(html).toContain("Keep my changes");
  });

  it("is disabled while loading and shows why a template could not be loaded", () => {
    expect(render({ loading: true })).toMatch(/<select[^>]*\sdisabled=""/);
    expect(render({ error: "offline" })).toContain("offline");
  });
});
