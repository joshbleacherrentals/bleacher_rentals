import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The dialog is a Radix portal, which draws nothing on the server. What is under test is what the
// modal says, so the dialog frame is a bare container that keeps the props the modal gives it.
const dialog = vi.hoisted(() => ({
  roots: [] as { open?: boolean; onOpenChange?: (open: boolean) => void }[],
  contents: [] as Record<string, unknown>[],
}));
vi.mock("@/components/ui/dialog", () => {
  const frame = ({ children, ...rest }: { children?: React.ReactNode }) => (
    <div {...rest}>{children}</div>
  );
  return {
    Dialog: (props: {
      open?: boolean;
      onOpenChange?: (open: boolean) => void;
      children?: React.ReactNode;
    }) => {
      dialog.roots.push({ open: props.open, onOpenChange: props.onOpenChange });
      return props.open ? <div>{props.children}</div> : null;
    },
    DialogContent: ({ children, ...rest }: { children?: React.ReactNode }) => {
      dialog.contents.push(rest);
      return (
        <div data-slot="dialog-content" {...rest}>
          {children}
        </div>
      );
    },
    DialogHeader: frame,
    DialogTitle: ({ children }: { children?: React.ReactNode }) => (
      <h2 data-slot="dialog-title">{children}</h2>
    ),
    DialogDescription: ({ children }: { children?: React.ReactNode }) => (
      <p data-slot="dialog-description">{children}</p>
    ),
  };
});

import {
  bleacherEarningRows,
  type RevenueSources,
  type RoiEventRow,
} from "../utils/bleacherEarnings";
import type { RoiBleacher, RoiRange } from "../utils/gpsCosts";
import { repairCosts } from "../utils/repairCosts";
import { roiCostLabels } from "../utils/roiCostLabels";
import type { RoiBreakdownInputs } from "../hooks/useRoiData";
import { FIXED_RATES } from "../utils/roiCurrency";
import { trackerCosts } from "../utils/trackerCosts";
import { RoiBreakdownModal, type RoiBreakdownModalProps } from "./RoiBreakdownModal";

// docs/specs/accountant-roi-07-breakdown.md §2.4 (the screen), §2.5 (states) and §5,
// docs/specs/accountant-roi-08-revenue-by-event-start.md §2.5 (a Revenue row is an event) and
// docs/specs/accountant-roi-09-currency-switch.md §2.4 and §3 (E48, E49): the shown currency, no Rate
// column, a line that says the rate is fixed.

const noRates = { rateFor: () => null };
const TODAY = "2026-12-01";
const ALL_TIME: RoiRange = { from: null, to: null };
const NOV: RoiRange = { from: "2026-11-01", to: "2026-11-30" };
const FIXED_LINE = "Fixed rate: 1 USD = 1.37 CAD.";

const T15 = "type-15-row";
const T10 = "type-10-row";
const T7 = "type-7-row";

const live = (id: string, over: Partial<RoiBleacher> = {}): RoiBleacher => ({
  id,
  bleacher_number: 1234,
  linxup_device_id: null,
  created_at: "2026-10-30 15:00:00+00",
  ...over,
});

/**
 * One bleacher, B15, on three events: the event of the request (4,100 x 2, 3,100 x 5, 2,200 x 4, a 5%
 * discount: 3,895 on Mar 3), 4,100 on Apr 9 and 1,000 on May 2. No payment anywhere.
 */
const eventRow = (
  id: string,
  name: string | null,
  start: string,
  over: Partial<RoiEventRow> = {},
) => ({
  id,
  event_name: name,
  event_start: start,
  address_state_province: null,
  sales_office_uuid: null,
  tax_percent: null,
  tax_amount_cents: null,
  contract_revenue_cents: null,
  ...over,
});
const b1Sources = (over: Partial<RevenueSources> = {}): RevenueSources => ({
  events: [
    eventRow("E1", "Spring Fair", "2031-03-03", { tax_percent: 8 }),
    eventRow("E2", "Summer Cup", "2031-04-09"),
    eventRow("E3", "Fall Classic", "2031-05-02"),
  ],
  lines: [
    { event_uuid: "E1", bleacher_type_uuid: T15, quantity: 2, value_cents: 410_000 },
    { event_uuid: "E1", bleacher_type_uuid: T10, quantity: 5, value_cents: 310_000 },
    { event_uuid: "E1", bleacher_type_uuid: T7, quantity: 4, value_cents: 220_000 },
    { event_uuid: "E1", bleacher_type_uuid: null, quantity: 1, value_cents: -162_500 },
    { event_uuid: "E2", bleacher_type_uuid: T15, quantity: 1, value_cents: 410_000 },
    { event_uuid: "E3", bleacher_type_uuid: T15, quantity: 1, value_cents: 100_000 },
  ],
  assigned: [
    { event_uuid: "E1", bleacher_uuid: "B15", bleacher_type_uuid: T15 },
    { event_uuid: "E2", bleacher_uuid: "B15", bleacher_type_uuid: T15 },
    { event_uuid: "E3", bleacher_uuid: "B15", bleacher_type_uuid: T15 },
  ],
  attachedCounts: [],
  ...over,
});
const cadOffice = (e: RoiEventRow) => (e.sales_office_uuid === "office-ca" ? "CAD" : "USD");

function inputs(over: Partial<RoiBreakdownInputs> = {}): RoiBreakdownInputs {
  return {
    earningRows: bleacherEarningRows(b1Sources(), cadOffice),
    costs: [],
    bleachers: [live("B15")],
    labels: new Map(),
    range: ALL_TIME,
    today: TODAY,
    rates: noRates,
    currency: "USD",
    ...over,
  };
}

/** The costs of B5: three trackers, a repair and the GPS of a bleacher created on Oct 30. */
function b5(): RoiBreakdownInputs {
  const trackers = [
    {
      id: "T-nov25",
      date: "2026-11-25",
      pay_cents: null,
      bleacher_uuid: "B1",
      actual_bleacher_uuid: null,
      driver_uuid: "D1",
      distance_meters: null,
      drive_minutes: null,
    },
    {
      id: "T-nov22",
      date: "2026-11-22",
      pay_cents: null,
      bleacher_uuid: "B1",
      actual_bleacher_uuid: null,
      driver_uuid: "D1",
      distance_meters: 160_000,
      drive_minutes: null,
    },
    {
      id: "T-nov18",
      date: "2026-11-18",
      pay_cents: 30_000,
      bleacher_uuid: "B1",
      actual_bleacher_uuid: null,
      driver_uuid: "D1",
      distance_meters: null,
      drive_minutes: null,
    },
  ];
  const repairs = [
    {
      id: "R-nov20",
      event_start: "2026-11-20",
      currency: "USD",
      event_name: "Brake repair",
      vendor_uuid: "V1",
    },
  ];
  const costs = [
    ...trackerCosts(
      trackers,
      [{ id: "D1", pay_rate_cents: 530, pay_currency: "USD", pay_per_unit: "KM" }],
      [{ id: "R", driver_uuid: "D1", min_value: 100, max_value: null, rate: 3.5 }],
    ),
    ...repairCosts(repairs, [
      {
        maintenance_event_uuid: "R-nov20",
        bleacher_uuid: "B1",
        labor_cents: 10_000,
        parts_cents: 8_000,
        tax_cents: 1_300,
        freight_cents: 700,
        credit_card_fee_cents: 0,
      },
    ]),
  ];
  return {
    earningRows: [],
    costs,
    bleachers: [live("B1", { linxup_device_id: "LX-1" })],
    labels: roiCostLabels({
      trackers,
      drivers: [{ id: "D1", first_name: "Ada", last_name: "Lovelace" }],
      repairs,
      vendors: [{ id: "V1", display_name: "Acme Welding" }],
    }),
    range: NOV,
    today: TODAY,
    rates: noRates,
    currency: "USD",
  };
}

const closed: RoiBreakdownModalProps["onClose"] = () => {};
function render(props: Partial<RoiBreakdownModalProps> & Pick<RoiBreakdownModalProps, "kind">) {
  return renderToStaticMarkup(
    <RoiBreakdownModal
      bleacher={{ id: "B15", number: 1234 }}
      inputs={inputs()}
      onClose={closed}
      {...props}
    />,
  );
}

const textOf = (html: string) => html.replace(/<[^>]*>/g, "");

/** The cells of the heading row, the body rows and the total row, as text. */
function table(html: string) {
  const headings = [...html.matchAll(/<th[^>]*>([^]*?)<\/th>/g)].map((m) => textOf(m[1]));
  const rows = [
    ...html.matchAll(/<tr[^>]*data-testid="roi-breakdown-row"[^>]*>([^]*?)<\/tr>/g),
  ].map((m) => [...m[1].matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map((c) => textOf(c[1])));
  const total = html.match(/<tr[^>]*data-testid="roi-breakdown-total"[^>]*>([^]*?)<\/tr>/);
  const totalCells = total
    ? [...total[1].matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map((c) => textOf(c[1]))
    : null;
  return { headings, rows, totalCells };
}
const element = (html: string, testId: string) => {
  const m = html.match(new RegExp(`<[a-z0-9]+([^>]*data-testid="${testId}"[^>]*)>([^<]*)`));
  return m ? { attrs: m[1], text: m[2] } : null;
};

beforeEach(() => {
  dialog.roots.length = 0;
  dialog.contents.length = 0;
});

describe("the frame (§2.4)", () => {
  it("is open, wide, and its body scrolls from 70% of the screen", () => {
    const html = render({ kind: "revenue" });
    expect(dialog.roots.at(-1)?.open).toBe(true);
    expect(html).toContain('data-testid="roi-breakdown"');
    expect(String(dialog.contents.at(-1)?.className)).toContain("sm:max-w-5xl");
    expect(html).toContain("max-h-[70vh]");
    expect(html).toMatch(/overflow-auto|overflow-y-auto/);
  });

  it("closes through onOpenChange(false), which is the X, Escape and a click outside", () => {
    const onClose = vi.fn();
    render({ kind: "revenue", onClose });
    dialog.roots.at(-1)!.onOpenChange!(true);
    expect(onClose).not.toHaveBeenCalled();
    dialog.roots.at(-1)!.onOpenChange!(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("draws no link and no sort button: a row opens nothing, the headings do not sort (D40, D41)", () => {
    for (const kind of ["revenue", "costs"] as const) {
      const html = render({
        kind,
        inputs: kind === "revenue" ? inputs() : b5(),
        bleacher: { id: kind === "revenue" ? "B15" : "B1", number: 1 },
      });
      expect(html).not.toContain("<a ");
      expect(html).not.toContain("<button");
      expect(html).not.toContain("cursor-pointer");
    }
  });
});

describe("the title and the line under it (§2.4)", () => {
  it("Bleacher 1234 · Revenue and Bleacher 1234 · Costs", () => {
    expect(textOf(render({ kind: "revenue" }))).toContain("Bleacher 1234 · Revenue");
    expect(textOf(render({ kind: "costs" }))).toContain("Bleacher 1234 · Costs");
  });

  it("a bleacher with no number is Bleacher —", () => {
    const html = render({ kind: "revenue", bleacher: { id: "B15", number: null } });
    expect(html).toContain("Bleacher — · Revenue");
  });

  it("the line under it is the range, a middle dot, and the sentence that the rate is fixed, for both kinds", () => {
    const range = { from: "2026-10-01", to: "2026-12-31" };
    for (const kind of ["revenue", "costs"] as const) {
      const html = render({ kind, inputs: inputs({ range }) });
      expect(html).toContain("Oct 1, 2026 – Dec 31, 2026 · Fixed rate: 1 USD = 1.37 CAD.");
    }
  });

  it("words the range as the tab does: From, Until and All time", () => {
    const line = (range: RoiRange) =>
      textOf(render({ kind: "revenue", inputs: inputs({ range }) }));
    expect(line({ from: "2026-10-01", to: null })).toContain("From Oct 1, 2026 · Fixed rate:");
    expect(line({ from: null, to: "2026-12-31" })).toContain("Until Dec 31, 2026 · Fixed rate:");
    expect(line(ALL_TIME)).toContain("All time · Fixed rate:");
  });
});

describe("the Revenue table (D33 replaced by spec 08, D56)", () => {
  it("has the columns Event, Starts on, Earned, Earned USD, in this order: no Payment and no Rate column", () => {
    expect(table(render({ kind: "revenue" })).headings).toEqual([
      "Event",
      "Starts on",
      "Earned",
      "Earned USD",
    ]);
  });

  it("three events, newest start first; a USD row has a dash in Earned", () => {
    const { rows } = table(render({ kind: "revenue" }));
    expect(rows).toEqual([
      ["Fall Classic", "May 2, 2031", "—", "$1,000.00"],
      ["Summer Cup", "Apr 9, 2031", "—", "$4,100.00"],
      ["Spring Fair", "Mar 3, 2031", "—", "$3,895.00"],
    ]);
  });

  it("the total row says Total, has the total in the last column and nothing in the others", () => {
    const html = render({ kind: "revenue" });
    expect(table(html).totalCells).toEqual(["Total", "", "", "$8,995.00"]);
    expect(element(html, "roi-breakdown-total")).not.toBeNull();
  });

  it("each row has the test id of a row, and there is one for each event", () => {
    expect(render({ kind: "revenue" }).match(/data-testid="roi-breakdown-row"/g)).toHaveLength(3);
  });

  it("says nothing about payments anywhere", () => {
    const html = textOf(render({ kind: "revenue" }));
    expect(html).not.toMatch(/payment|paid/i);
  });

  it("an event that has not started yet is a row like any other, with no mark", () => {
    const rows = bleacherEarningRows(
      b1Sources({
        events: [eventRow("E1", "Spring Fair", "2099-03-01", { tax_percent: 8 })],
      }),
      cadOffice,
    );
    const html = render({ kind: "revenue", inputs: inputs({ earningRows: rows }) });
    expect(table(html).rows).toEqual([["Spring Fair", "Mar 1, 2099", "—", "$3,895.00"]]);
    expect(html).not.toContain("*");
  });

  describe("a CAD event in the USD view (D54, D56)", () => {
    const cad = () =>
      inputs({
        earningRows: bleacherEarningRows(
          b1Sources({
            events: [
              eventRow("E1", "Spring Fair", "2031-03-03", {
                tax_percent: 8,
                sales_office_uuid: "office-ca",
              }),
            ],
          }),
          cadOffice,
        ),
      });

    it("shows the earning in CAD and the earning in USD at the fixed rate: C$3,895.00 is $2,843.07", () => {
      const html = render({ kind: "revenue", inputs: cad() });
      expect(table(html).rows).toEqual([["Spring Fair", "Mar 3, 2031", "C$3,895.00", "$2,843.07"]]);
      expect(table(html).totalCells?.at(-1)).toBe("$2,843.07");
    });

    it("has no asterisk and no note about the rate, even though the converter knows nothing", () => {
      const html = render({ kind: "revenue", inputs: cad() });
      expect(html).not.toContain("*");
      expect(html).not.toContain('data-testid="roi-breakdown-note"');
      expect(html).not.toContain("because the exchange rates are not available");
    });
  });

  it("names an event that has no name Untitled event", () => {
    const rows = bleacherEarningRows(
      b1Sources({ events: [eventRow("E1", null, "2031-03-03", { tax_percent: 8 })] }),
      cadOffice,
    );
    expect(
      table(render({ kind: "revenue", inputs: inputs({ earningRows: rows }) })).rows[0][0],
    ).toBe("Untitled event");
  });

  it("lists the rows of the range only, and the total of those", () => {
    const html = render({
      kind: "revenue",
      inputs: inputs({ range: { from: "2031-04-01", to: "2031-06-30" } }),
    });
    const t = table(html);
    expect(t.rows.map((r) => r[1])).toEqual(["May 2, 2031", "Apr 9, 2031"]);
    expect(t.totalCells?.at(-1)).toBe("$5,100.00");
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §2.4 and §3 (E48): the same lists in CAD.
describe("the Revenue table in CAD (D50, D54, D56)", () => {
  /** A USD event of 389,500 and a CAD event of 137,000, on one date, one bleacher. */
  const mixed = () =>
    inputs({
      currency: "CAD",
      rates: FIXED_RATES,
      earningRows: bleacherEarningRows(
        b1Sources({
          events: [
            eventRow("E-usd", "Event A", "2031-03-03"),
            eventRow("E-cad", "Event B", "2031-03-03", { sales_office_uuid: "office-ca" }),
          ],
          lines: [
            { event_uuid: "E-usd", bleacher_type_uuid: T15, quantity: 1, value_cents: 389_500 },
            { event_uuid: "E-cad", bleacher_type_uuid: T15, quantity: 1, value_cents: 137_000 },
          ],
          assigned: [
            { event_uuid: "E-usd", bleacher_uuid: "B15", bleacher_type_uuid: T15 },
            { event_uuid: "E-cad", bleacher_uuid: "B15", bleacher_type_uuid: T15 },
          ],
        }),
        cadOffice,
      ),
    });

  it("has the columns Event, Starts on, Earned, Earned CAD", () => {
    expect(table(render({ kind: "revenue", inputs: mixed() })).headings).toEqual([
      "Event",
      "Starts on",
      "Earned",
      "Earned CAD",
    ]);
  });

  it("E48: the USD event shows $3,895.00 and C$5,336.15, the CAD event a dash and C$1,370.00", () => {
    const { rows, totalCells } = table(render({ kind: "revenue", inputs: mixed() }));
    expect(rows).toEqual([
      ["Event A", "Mar 3, 2031", "$3,895.00", "C$5,336.15"],
      ["Event B", "Mar 3, 2031", "—", "C$1,370.00"],
    ]);
    expect(totalCells).toEqual(["Total", "", "", "C$6,706.15"]);
  });

  it("E48: in USD, the same data shows a dash and $3,895.00 for the USD event, and C$1,370.00 and $1,000.00", () => {
    const { rows, totalCells } = table(
      render({ kind: "revenue", inputs: { ...mixed(), currency: "USD" } }),
    );
    expect(rows).toEqual([
      ["Event A", "Mar 3, 2031", "—", "$3,895.00"],
      ["Event B", "Mar 3, 2031", "C$1,370.00", "$1,000.00"],
    ]);
    expect(totalCells).toEqual(["Total", "", "", "$4,895.00"]);
  });

  it("has no asterisk and no note in CAD either", () => {
    const html = render({ kind: "revenue", inputs: mixed() });
    expect(html).not.toContain("*");
    expect(html).not.toContain("roi-breakdown-note");
  });

  it("says that the rate is fixed in CAD too", () => {
    expect(textOf(render({ kind: "revenue", inputs: mixed() }))).toContain(FIXED_LINE);
  });
});

describe("the Costs table (D34, D36, D38, D39)", () => {
  const costs = () => render({ kind: "costs", bleacher: { id: "B1", number: 1 }, inputs: b5() });

  it("has the columns Date, Type, Description, Amount, Amount USD, in this order: no Rate column", () => {
    expect(table(costs()).headings).toEqual([
      "Date",
      "Type",
      "Description",
      "Amount",
      "Amount USD",
    ]);
  });

  it("B5: the trackers, the repair and last the GPS, with a dash in Amount for every USD row", () => {
    expect(table(costs()).rows).toEqual([
      ["Nov 25, 2026", "Work tracker", "Ada Lovelace", "—", "$0.00"],
      ["Nov 22, 2026", "Work tracker", "Ada Lovelace", "—", "$560.00"],
      ["Nov 20, 2026", "Repair", "Brake repair · Acme Welding", "—", "$200.00"],
      ["Nov 18, 2026", "Work tracker", "Ada Lovelace", "—", "$300.00"],
      ["Nov 1, 2026 – Nov 30, 2026", "GPS", "GPS · 30 days", "—", "$9.86"],
    ]);
  });

  it("B5: the total is $1,069.86", () => {
    expect(table(costs()).totalCells).toEqual(["Total", "", "", "", "$1,069.86"]);
  });

  it("a repair with no name is Repair, a driver with no name is Unknown driver", () => {
    const base = b5();
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...base, labels: new Map() },
    });
    const descriptions = table(html).rows.map((r) => r[2]);
    expect(descriptions).toContain("Repair");
    expect(descriptions).toContain("Unknown driver");
  });

  it("B7: a CAD tracker shows the amount in CAD and the amount in USD at the fixed rate, and no note", () => {
    const trackers = [
      {
        id: "T1",
        date: "2026-11-10",
        pay_cents: 13_700,
        bleacher_uuid: "B1",
        actual_bleacher_uuid: null,
        driver_uuid: "D1",
        distance_meters: null,
        drive_minutes: null,
      },
    ];
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: {
        earningRows: [],
        costs: trackerCosts(
          trackers,
          [{ id: "D1", pay_rate_cents: 0, pay_currency: "CAD", pay_per_unit: "KM" }],
          [],
        ),
        bleachers: [live("B1")],
        labels: roiCostLabels({
          trackers,
          drivers: [{ id: "D1", first_name: "Ada", last_name: "Lovelace" }],
          repairs: [],
          vendors: [],
        }),
        range: ALL_TIME,
        today: TODAY,
        rates: noRates,
        currency: "USD",
      },
    });
    expect(table(html).rows).toEqual([
      ["Nov 10, 2026", "Work tracker", "Ada Lovelace", "C$137.00", "$100.00"],
    ]);
    expect(element(html, "roi-breakdown-note")).toBeNull();
    expect(html).not.toContain("*");
  });

  it("a day of GPS is 1 day", () => {
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), costs: [], range: { from: TODAY, to: TODAY } },
    });
    const rows = table(html).rows;
    expect(rows).toEqual([["Dec 1, 2026 – Dec 1, 2026", "GPS", "GPS · 1 day", "—", "$0.33"]]);
  });
});

describe("no note and no asterisk (D56)", () => {
  it("is not drawn, in Revenue or in Costs, whatever the converter knows", () => {
    expect(render({ kind: "revenue" })).not.toContain("roi-breakdown-note");
    expect(
      render({ kind: "costs", bleacher: { id: "B1", number: 1 }, inputs: b5() }),
    ).not.toContain("roi-breakdown-note");
  });

  it("has no asterisk", () => {
    expect(render({ kind: "revenue" })).not.toContain("*");
    expect(
      render({ kind: "costs", bleacher: { id: "B1", number: 1 }, inputs: b5() }),
    ).not.toContain("*");
  });

  it("the line under the title is the only place the rate is said", () => {
    for (const kind of ["revenue", "costs"] as const) {
      const html = textOf(
        render({
          kind,
          inputs: kind === "revenue" ? inputs() : b5(),
          bleacher: { id: kind === "revenue" ? "B15" : "B1", number: 1 },
        }),
      );
      expect(html.match(/1\.37/g)).toHaveLength(1);
      expect(html).toContain(FIXED_LINE);
    }
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §2.4 and §3 (E49): the Costs list in CAD.
describe("the Costs table in CAD (D50, D54, D56)", () => {
  const costsIn = (currency: "USD" | "CAD") =>
    render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), currency, rates: FIXED_RATES },
    });

  it("has the columns Date, Type, Description, Amount, Amount CAD", () => {
    expect(table(costsIn("CAD")).headings).toEqual([
      "Date",
      "Type",
      "Description",
      "Amount",
      "Amount CAD",
    ]);
  });

  it("a USD tracker shows its own $ amount and the amount in CAD at 1.37", () => {
    const rows = table(costsIn("CAD")).rows;
    expect(rows[1]).toEqual([
      "Nov 22, 2026",
      "Work tracker",
      "Ada Lovelace",
      "$560.00",
      "C$767.20",
    ]);
    expect(rows[3]).toEqual([
      "Nov 18, 2026",
      "Work tracker",
      "Ada Lovelace",
      "$300.00",
      "C$411.00",
    ]);
  });

  it("E49: the GPS row is a USD amount: $9.86 and C$13.51", () => {
    const rows = table(costsIn("CAD")).rows;
    expect(rows.at(-1)).toEqual([
      "Nov 1, 2026 – Nov 30, 2026",
      "GPS",
      "GPS · 30 days",
      "$9.86",
      "C$13.51",
    ]);
  });

  it("in USD the GPS row has a dash in Amount, as before", () => {
    expect(table(costsIn("USD")).rows.at(-1)).toEqual([
      "Nov 1, 2026 – Nov 30, 2026",
      "GPS",
      "GPS · 30 days",
      "—",
      "$9.86",
    ]);
  });

  it("the total is in CAD: 1.37 times the total in USD", () => {
    const usd = table(costsIn("USD")).totalCells!.at(-1)!;
    const cad = table(costsIn("CAD")).totalCells!.at(-1)!;
    expect(usd).toBe("$1,069.86");
    expect(cad).toBe("C$1,465.71");
  });

  it("says that the rate is fixed", () => {
    expect(textOf(costsIn("CAD"))).toContain(FIXED_LINE);
  });
});

describe("nothing to list (D42, §2.5)", () => {
  it("with no row it says Nothing in this period. in place of the table and the total", () => {
    const html = render({
      kind: "revenue",
      inputs: inputs({ range: { from: "2040-01-01", to: "2040-12-31" } }),
    });
    expect(element(html, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
    expect(html).not.toContain("<table");
    expect(html).not.toContain('data-testid="roi-breakdown-total"');
    expect(html).not.toContain('data-testid="roi-breakdown-row"');
  });

  it("says it for Costs too, and keeps the title and the range line", () => {
    // No tracker, no repair and no GPS device.
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), costs: [], bleachers: [live("B1")], range: NOV },
    });
    expect(element(html, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
    expect(textOf(html)).toContain("Bleacher 1 · Costs");
    expect(textOf(html)).toContain("Nov 1, 2026 – Nov 30, 2026 · Fixed rate: 1 USD = 1.37 CAD.");
  });

  it("B8: a bleacher with a GPS device and nothing else has the GPS row only", () => {
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), costs: [], range: NOV },
    });
    expect(table(html).rows.map((r) => r[1])).toEqual(["GPS"]);
    expect(html).not.toContain("roi-breakdown-empty");
  });

  it("B8: a range that ends before the bleacher was created has no GPS row, so it says nothing in this period", () => {
    const html = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), costs: [], range: { from: null, to: "2026-10-29" } },
    });
    expect(element(html, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
  });

  it("B8: a bleacher with nothing says it in both modals", () => {
    const empty = inputs({ earningRows: [], costs: [], bleachers: [live("B15")] });
    for (const kind of ["revenue", "costs"] as const) {
      const html = render({ kind, inputs: empty });
      expect(element(html, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
    }
  });

  it("a bleacher that has left the table (deleted) says it too, even with rows of its own", () => {
    const html = render({ kind: "revenue", inputs: inputs({ bleachers: [live("B-other")] }) });
    expect(element(html, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
    const costs = render({
      kind: "costs",
      bleacher: { id: "B1", number: 1 },
      inputs: { ...b5(), bleachers: [live("B-other")] },
    });
    expect(element(costs, "roi-breakdown-empty")?.text).toBe("Nothing in this period.");
  });
});

describe("loading again (§2.5)", () => {
  it("with no inputs it says Loading... in the body and keeps its title", () => {
    for (const kind of ["revenue", "costs"] as const) {
      const html = render({ kind, inputs: undefined });
      expect(html).toContain("Loading...");
      expect(textOf(html)).toContain(`Bleacher 1234 · ${kind === "revenue" ? "Revenue" : "Costs"}`);
      expect(html).not.toContain("<table");
      expect(html).not.toContain("roi-breakdown-empty");
    }
  });

  it("is still an open dialog, so the X and Escape work", () => {
    render({ kind: "revenue", inputs: undefined });
    expect(dialog.roots.at(-1)?.open).toBe(true);
    expect(typeof dialog.roots.at(-1)?.onOpenChange).toBe("function");
  });
});
