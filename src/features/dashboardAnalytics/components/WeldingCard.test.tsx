import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AnalyticsCards, WeldingCard, WeldingStatsPanel } from "./AnalyticsCards";
import { ALL_TIME, figuresOf, yearOf } from "../utils/analyticsFixture";
import { fleetInputs } from "../utils/analyticsPageFixture";

// The card Welding Spend and its Show statistics button. The card keeps its size; the table is drawn
// in a panel under the grid of cards when it is open (defaultWeldingOpen stands for a click: the test
// renders to text, so nothing can be clicked).
// Fixture: welding services s2 (Welding, 2026, 232500) and s5 (Tires, 2025, 40000).

const text = (markup: string) =>
  markup
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const noop = () => {};

const render = (period = yearOf(2026), open = false) =>
  renderToStaticMarkup(
    <WeldingCard figures={figuresOf(fleetInputs(), period)} open={open} onToggle={noop} />,
  );

const panel = (period = yearOf(2026)) =>
  renderToStaticMarkup(<WeldingStatsPanel figures={figuresOf(fleetInputs(), period)} />);

describe("WeldingCard", () => {
  it("is closed at first: the button says Show statistics and no table is drawn", () => {
    const markup = renderToStaticMarkup(<AnalyticsCards figures={figuresOf(fleetInputs())} />);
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

  it("has the same size open and closed: the table is not inside the card", () => {
    const closed = render();
    const open = render(yearOf(2026), true);
    expect(closed).not.toContain("flex-[");
    expect(open).not.toContain("flex-[");
    expect(open).not.toContain('data-testid="welding-stats"');
    expect(text(open)).toContain("Hide statistics");
    expect(open).toContain('aria-expanded="true"');
  });

  it("open: the panel comes after all six cards, in a Category, Percent and Sum table", () => {
    const markup = renderToStaticMarkup(
      <AnalyticsCards figures={figuresOf(fleetInputs(), yearOf(2026))} defaultWeldingOpen />,
    );
    expect(markup.indexOf('data-testid="welding-stats"')).toBeGreaterThan(
      markup.indexOf('data-testid="card-welding"'),
    );
    const words = text(markup);
    expect(words).toContain("Hide statistics");
    expect(words).toContain("Category Percent Sum");
    expect(words).toContain("Welding 100.0% $2,325.00");
  });

  it("all time: one row per category that has welding, biggest sum first, and none for the others", () => {
    const words = text(panel(ALL_TIME));
    expect(words).toContain("Welding 50.0% $2,325.00 Tires 50.0% $400.00");
    expect(words).not.toContain("Hydraulics");
  });

  it("with no welding service: says so instead of rows", () => {
    const markup = renderToStaticMarkup(<WeldingStatsPanel figures={figuresOf({})} />);
    expect(text(markup)).toContain("No welding services");
    expect(markup).not.toContain('role="cell"');
  });
});
