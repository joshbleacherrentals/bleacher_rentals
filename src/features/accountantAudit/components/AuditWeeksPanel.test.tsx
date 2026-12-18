import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { AuditDriverRow } from "../utils/auditDriverRows";
import type { AuditWeek } from "../utils/auditWeeks";
import { AuditWeeksPanel, openWeekPage } from "./AuditWeeksPanel";

// docs/specs/accountant-audit-06-weeks-under-driver.md §1 (D5, D8, D9, D10).

function week(id: string, over: Partial<AuditWeek> = {}): AuditWeek {
  return {
    groupId: id,
    weekStart: "2026-12-07",
    weekEnd: "2026-12-13",
    billNumber: "12/07-12/13",
    tripCount: 6,
    subtotalCents: 186000,
    taxCents: 24180,
    totalCents: 210180,
    isPaid: false,
    workTrackersHref: "/work-trackers/2026-12-07/u1",
    ...over,
  };
}

const row = (over: Partial<AuditDriverRow> = {}): AuditDriverRow => ({
  driverUuid: "d1",
  firstName: "Marcus",
  lastName: "Reid",
  payCurrency: "CAD",
  distanceMeters: 0,
  driveMinutes: 0,
  tripCount: 18,
  subtotalCents: 555500,
  paidCents: 245500,
  weeks: [
    week("g4", {
      weekStart: "2026-12-14",
      weekEnd: "2026-12-20",
      billNumber: "12/14-12/20",
      tripCount: 4,
      subtotalCents: 124000,
      totalCents: 140120,
      workTrackersHref: "/work-trackers/2026-12-14/u1",
    }),
    week("g3"),
    week("g2", {
      weekStart: "2026-11-30",
      weekEnd: "2026-12-06",
      billNumber: "11/30-12/06",
      tripCount: 5,
      subtotalCents: 152500,
      totalCents: 172325,
      isPaid: true,
      workTrackersHref: "/work-trackers/2026-11-30/u1",
    }),
    week("g1", {
      weekStart: "2026-11-23",
      weekEnd: "2026-11-29",
      billNumber: "11/23-11/29",
      tripCount: 3,
      subtotalCents: 93000,
      totalCents: 105090,
      isPaid: true,
      workTrackersHref: "/work-trackers/2026-11-23/u1",
    }),
  ],
  ...over,
});

const render = (r: AuditDriverRow = row()) => renderToStaticMarkup(<AuditWeeksPanel row={r} />);

describe("the columns (D8)", () => {
  it("are the week, Bill #, Trips, Subtotal, Total and Payment status, with the currency in the heads", () => {
    const html = render();
    const heads = [...html.matchAll(/<th[^>]*>([^<]*(?:<!-- -->[^<]*)*)<\/th>/g)].map((m) =>
      m[1].replace(/<!-- -->/g, ""),
    );
    expect(heads).toEqual([
      "Work tracker (week)",
      "Bill #",
      "Trips",
      "Subtotal (CAD)",
      "Total (CAD)",
      "Payment status",
    ]);
  });

  it("says whose work trackers they are", () => {
    expect(render()).toContain("Work trackers of Marcus Reid");
    expect(render(row({ firstName: null, lastName: null }))).toContain(
      "Work trackers of Unknown Driver",
    );
  });
});

describe("a week (D8, D9, D10)", () => {
  const rows = (html: string) =>
    [...html.matchAll(/data-testid="audit-week-row".*?<\/tr>/g)].map((m) => m[0]);

  it("has one line per week, in the order it is given (newest first)", () => {
    const html = render();
    expect(rows(html)).toHaveLength(4);
    const order = ["Dec 14 - Dec 20, 2026", "Dec 07 - Dec 13, 2026", "Nov 30 - Dec 06, 2026"];
    const positions = order.map((label) => html.indexOf(label));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("prints the dates, Bill #, trips, subtotal and total without the currency code", () => {
    const line = rows(render())[1];
    expect(line).toContain("Dec 07 - Dec 13, 2026");
    expect(line).toContain("12/07-12/13");
    expect(line).toContain(">6<");
    expect(line).toContain("$1,860.00");
    expect(line).toContain("$2,101.80");
    expect(line).not.toContain("CAD");
  });

  it("links the week to its Work Trackers page, in a new tab, safely", () => {
    const html = render();
    const links = [...html.matchAll(/<a [^>]*data-testid="audit-week-link"[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(links).toHaveLength(4);
    expect(links[1]).toContain('href="/work-trackers/2026-12-07/u1"');
    for (const link of links) {
      expect(link).toContain('target="_blank"');
      expect(link).toContain('rel="noopener noreferrer"');
    }
  });

  it("makes the whole line clickable, with the pointer cursor", () => {
    for (const line of rows(render())) expect(line).toContain("cursor-pointer");
  });

  it("shows Paid or Not paid with the existing pill, never a dash", () => {
    const lines = rows(render());
    expect(lines[0]).toContain("Not paid");
    expect(lines[1]).toContain("Not paid");
    expect(lines[2]).toContain(">Paid<");
    expect(lines[3]).toContain(">Paid<");
    for (const line of lines) expect(line).not.toContain('data-payment="none"');
  });
});

describe("the total line (D8)", () => {
  const total = (html: string) => html.match(/data-testid="audit-weeks-total".*?<\/tr>/)?.[0] ?? "";

  it("counts the weeks and adds the trips, the subtotals and the totals", () => {
    const line = total(render());
    expect(line.replace(/<!-- -->/g, "")).toContain("Total, 4 weeks");
    expect(line).toContain(">18<");
    expect(line).toContain("$5,555.00");
    // 140,120 + 210,180 + 172,325 + 105,090 = 627,715 cents
    expect(line).toContain("$6,277.15");
  });

  it("says Paid with the paid subtotal (before tax)", () => {
    expect(total(render()).replace(/<!-- -->/g, "")).toContain("Paid $2,455.00");
  });

  it("says week, not weeks, for one", () => {
    const one = row({ weeks: [week("g1")], tripCount: 6, subtotalCents: 186000, paidCents: 0 });
    expect(total(render(one)).replace(/<!-- -->/g, "")).toContain("Total, 1 week");
  });
});

describe("a click on a week line (D10, amended 2026-12-18)", () => {
  it("opens the Work Trackers page in a new tab, with no opener", () => {
    const opened: unknown[][] = [];
    openWeekPage({ closest: () => null }, "/work-trackers/2026-12-07/u1", (...args) =>
      opened.push(args),
    );
    expect(opened).toEqual([["/work-trackers/2026-12-07/u1", "_blank", "noopener,noreferrer"]]);
  });

  it("leaves a click that hit the week's own link to the link, so the page opens once", () => {
    const opened: unknown[][] = [];
    openWeekPage({ closest: () => ({}) as Element }, "/work-trackers/2026-12-07/u1", (...args) =>
      opened.push(args),
    );
    expect(opened).toEqual([]);
  });

  it("asks only for the nearest link of the clicked element", () => {
    const asked: string[] = [];
    openWeekPage(
      {
        closest: (selector: string) => {
          asked.push(selector);
          return null;
        },
      },
      "/x",
      () => {},
    );
    expect(asked).toEqual(["a"]);
  });
});
