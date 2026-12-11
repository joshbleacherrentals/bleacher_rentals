import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WeldingCard } from "./AnalyticsCards";
import { ALL_TIME, figuresOf, yearOf } from "../utils/analyticsFixture";
import { fleetInputs } from "../utils/analyticsPageFixture";

// The card Welding Spend and its Show statistics button. The table is drawn inside the card when it is
// open (defaultOpen stands for a click: the test renders to text, so nothing can be clicked).
// Fixture: welding services s2 (Welding, 2026, 232500) and s5 (Tires, 2025, 40000).

const text = (markup: string) =>
  markup
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const render = (period = yearOf(2026), defaultOpen = false) =>
  renderToStaticMarkup(
    <WeldingCard figures={figuresOf(fleetInputs(), period)} defaultOpen={defaultOpen} />,
  );

describe("WeldingCard", () => {
  it("is closed at first: the button says Show statistics and no table is drawn", () => {
    const markup = render();
    expect(text(markup)).toContain("Show statistics");
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('data-testid="welding-stats"');
  });

  it("puts the button last in the card", () => {
    const markup = render();
    expect(markup.lastIndexOf("welding-stats-toggle")).toBeGreaterThan(
      markup.lastIndexOf("card-welding-note"),
    );
    expect(markup).toContain("mt-auto");
  });

  it("shares the row when closed and keeps the width of its table when open", () => {
    expect(render()).toContain("flex-[1_1_230px]");
    const open = render(yearOf(2026), true);
    expect(open).toContain("flex-[0_1_460px]");
    expect(open).not.toContain("flex-[1_1_230px]");
  });

  it("open: a Category, Percent and Sum table, and the button says Hide statistics", () => {
    const markup = render(yearOf(2026), true);
    const words = text(markup);
    expect(words).toContain("Hide statistics");
    expect(words).toContain("Category Percent Sum");
    expect(words).toContain("Welding 100.0% $2,325.00");
    expect(markup).toContain('aria-expanded="true"');
  });

  it("all time: one row per category that has welding, biggest sum first, and none for the others", () => {
    const words = text(render(ALL_TIME, true));
    expect(words).toContain("Welding 50.0% $2,325.00 Tires 50.0% $400.00");
    expect(words).not.toContain("Hydraulics");
  });

  it("open with no welding service: says so instead of rows", () => {
    const markup = renderToStaticMarkup(<WeldingCard figures={figuresOf({})} defaultOpen />);
    expect(text(markup)).toContain("No welding services");
    expect(markup).not.toContain('role="cell"');
  });
});
