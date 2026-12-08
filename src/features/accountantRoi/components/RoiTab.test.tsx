import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { DateTime } from "luxon";

// docs/specs/accountant-roi-05-tab.md §1.1 to §1.5, §2.1, §3, §5 and §6 (D13 to D25),
// docs/specs/accountant-roi-07-breakdown.md §2.5 and §5 (the open modal is the tab's state), and
// docs/specs/accountant-roi-09-currency-switch.md §2.3 and §5 (D50 to D55: the switch, the caption,
// the standing line about the rate, the file's suffix).

let range: { from: string | null; to: string | null } = { from: null, to: null };
let isInverted = false;
const setRange = vi.fn();
let data: {
  numbers: { rows: RoiRowNumbers[]; fallbackCount: number } | undefined;
  breakdown: RoiBreakdownInputs | undefined;
  isLoading: boolean;
  error: Error | undefined;
};
const dataCalls: { from: string | null; to: string | null }[] = [];
const currencyCalls: ("USD" | "CAD")[] = [];
let currency: "USD" | "CAD" = "USD";
const setCurrency = vi.fn();
const toggleProps: { value: "USD" | "CAD"; onChange: (next: "USD" | "CAD") => void }[] = [];
const csvRegistrations: [string, () => string, boolean, string | undefined][] = [];
const controlsProps: { range: unknown; onChange: unknown; today?: DateTime }[] = [];
const tableProps: {
  currency?: "USD" | "CAD";
  onSort: (key: RoiSortKey) => void;
  onOpen: (row: RoiRowNumbers, kind: RoiBreakdownKind) => void;
}[] = [];
const modalProps: RoiBreakdownModalProps[] = [];

// The sort is the tab's own state (D25). A static render cannot click, so the test holds the state:
// it hands the tab the sort it wants and records the setter the tab calls on a click.
// The open modal is the tab's other state (spec 07): it starts as null, the sort starts as an object.
let currentSort: RoiSort = { key: "number", direction: "asc" };
let currentOpen: { bleacherId: string; number: number | null; kind: RoiBreakdownKind } | null =
  null;
const setSortSpy = vi.fn();
const setOpenSpy = vi.fn();
vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    // A lazy initial value (the day of "now") is left alone; the modal starts as null; the sort is
    // a plain value.
    useState: (initial: unknown) =>
      typeof initial === "function"
        ? actual.useState(initial as () => unknown)
        : initial === null
          ? [currentOpen, setOpenSpy]
          : [currentSort, setSortSpy],
  };
});

vi.mock("../hooks/useRoiRange", () => ({
  useRoiRange: () => ({ range, setRange, isInverted }),
}));
vi.mock("../hooks/useRoiCurrency", () => ({
  useRoiCurrency: () => ({ currency, setCurrency }),
}));
vi.mock("../hooks/useRoiData", () => ({
  useRoiData: (r: { from: string | null; to: string | null }, c: "USD" | "CAD") => {
    dataCalls.push(r);
    currencyCalls.push(c);
    return data;
  },
}));
vi.mock("@/components/csvExport/CsvExport", () => ({
  useRegisterCsvExport: (
    prefix: string,
    getCsv: () => string,
    disabled: boolean,
    suffix?: string,
  ) => {
    csvRegistrations.push([prefix, getCsv, disabled, suffix]);
  },
}));
// The switch has its own test; here only what the tab hands it is recorded.
vi.mock("./RoiCurrencyToggle", () => ({
  RoiCurrencyToggle: (props: { value: "USD" | "CAD"; onChange: (next: "USD" | "CAD") => void }) => {
    toggleProps.push(props);
    return <div data-testid="roi-currency-toggle" />;
  },
}));
vi.mock("@/features/accountantAudit/components/AuditRangeControls", () => ({
  AuditRangeControls: (props: { range: unknown; onChange: unknown; today?: DateTime }) => {
    controlsProps.push(props);
    return <div data-testid="audit-range-controls" />;
  },
}));
// The real table is drawn; only what the tab hands it is recorded.
vi.mock("./RoiTable", async (orig) => {
  const actual = await orig<typeof import("./RoiTable")>();
  return {
    ...actual,
    RoiTable: (props: Parameters<typeof actual.RoiTable>[0]) => {
      tableProps.push(props);
      return actual.RoiTable(props);
    },
  };
});

// The modal has its own test; here only what the tab hands it is recorded.
vi.mock("./RoiBreakdownModal", () => ({
  RoiBreakdownModal: (props: RoiBreakdownModalProps) => {
    modalProps.push(props);
    return <div data-testid="roi-breakdown-stub" />;
  },
}));

import type { RoiBreakdownInputs } from "../hooks/useRoiData";
import type { RoiBreakdownKind } from "../utils/roiBreakdown";
import type { RoiRowNumbers } from "../utils/roiNumbers";
import { DEFAULT_ROI_SORT, type RoiSort, type RoiSortKey } from "../utils/roiSort";
import type { RoiBreakdownModalProps } from "./RoiBreakdownModal";
import { COSTS_HINT, MARGIN_HINT, PROFIT_HINT, REVENUE_HINT, ROI_HINT, RoiTab } from "./RoiTab";

const RATE_LINE = "Amounts are converted at the fixed rate 1 USD = 1.37 CAD.";

const row = (
  id: string,
  number: number | null,
  over: Partial<RoiRowNumbers> = {},
): RoiRowNumbers => ({
  bleacherId: id,
  bleacherNumber: number,
  revenueCents: 0,
  costsCents: 0,
  profitCents: 0,
  roi: null,
  margin: null,
  ...over,
});

// E11 of the plan (§1): revenue 3,895, costs 810, profit 3,085, ROI 380.86%, margin 79.20%.
const e11 = (id: string, number: number | null) =>
  row(id, number, {
    revenueCents: 389500,
    costsCents: 81000,
    profitCents: 308500,
    roi: (3085 / 810) * 100,
    margin: (3085 / 3895) * 100,
  });

/** What the modal is given: the data of the numbers, with the range of the tab. */
const BREAKDOWN: RoiBreakdownInputs = {
  earningRows: [],
  costs: [],
  bleachers: [],
  labels: new Map(),
  range: { from: "2026-11-01", to: "2026-11-30" },
  today: "2026-12-01",
  rates: { rateFor: () => null },
  currency: "USD",
};

const render = () => renderToStaticMarkup(<RoiTab />);

/** The element with this test id: its attributes and the text that follows its opening tag. */
function element(html: string, testId: string) {
  const match = html.match(new RegExp(`<[a-z0-9]+([^>]*data-testid="${testId}"[^>]*)>([^<]*)`));
  return match ? { attrs: match[1], text: match[2] } : null;
}

const numbersOfRows = (html: string) =>
  [...html.matchAll(/<tr[^>]*data-testid="roi-row"[^>]*>/g)].map(
    (m) => m[0].match(/data-bleacher-number="([^"]*)"/)?.[1],
  );
const lastCsv = () => csvRegistrations.at(-1)!;
/** The bleacher numbers in the first column of the CSV, after the header line. */
const csvNumbers = (csv: string) =>
  csv
    .replace("﻿", "")
    .split("\r\n")
    .slice(1)
    .map((line) => line.split(",")[0]);

/** What a click does: the tab hands setSort either the next sort or a function of the current one. */
const sortAfterClick = (current: RoiSort, key: RoiSortKey): RoiSort => {
  currentSort = current;
  setSortSpy.mockReset();
  render();
  tableProps.at(-1)!.onSort(key);
  expect(setSortSpy).toHaveBeenCalledTimes(1);
  const arg = setSortSpy.mock.calls[0][0];
  return typeof arg === "function" ? arg(current) : arg;
};

beforeEach(() => {
  range = { from: null, to: null };
  isInverted = false;
  setRange.mockReset();
  setSortSpy.mockReset();
  setOpenSpy.mockReset();
  currentSort = DEFAULT_ROI_SORT;
  currentOpen = null;
  dataCalls.length = 0;
  currencyCalls.length = 0;
  currency = "USD";
  setCurrency.mockReset();
  toggleProps.length = 0;
  csvRegistrations.length = 0;
  controlsProps.length = 0;
  tableProps.length = 0;
  modalProps.length = 0;
  data = {
    numbers: { rows: [e11("a", 20), e11("b", 10), e11("c", 30)], fallbackCount: 0 },
    breakdown: BREAKDOWN,
    isLoading: false,
    error: undefined,
  };
});

describe("the texts of §3", () => {
  it("Revenue says that every booking counts in full on its start day, paid or not, and that tax is not revenue", () => {
    expect(REVENUE_HINT).toBe(
      "What the bookings are expected to bring, counted in full on the day each booking starts. Every booking that is booked or has unsigned changes counts, whether it has been paid or not; payments are not used. Each bleacher of a booking earns the price of its type after the discount, without tax. A booking with no line items has no prices: its contract amount without tax is shared equally over all the bleachers attached to it, deleted ones included.",
    );
  });

  it("Costs says what is counted and the GPS price", () => {
    expect(COSTS_HINT).toBe(
      "Completed work trackers of the bleacher by the day of the trip (the driver's pay, or worked out from the driver's rate and the distance or drive time when the tracker has none), repairs by their start date, and GPS: $120 a year for each bleacher with a GPS tracker, for the days of the range up to today.",
    );
  });

  it("Profit, ROI and Margin say how they are worked out and when they are a dash", () => {
    expect(PROFIT_HINT).toBe("Revenue minus Costs.");
    expect(ROI_HINT).toBe("Profit divided by Costs, in percent. A dash when Costs are 0.");
    expect(MARGIN_HINT).toBe("Profit divided by Revenue, in percent. A dash when Revenue is 0.");
  });
});

describe("the layout (§1.2, §2.3)", () => {
  it("is the tab, the range controls, the switch, the caption, the standing line and the table, in this order", () => {
    const html = render();
    expect(html).toContain('data-testid="roi-tab"');
    const controls = html.indexOf('data-testid="audit-range-controls"');
    const toggle = html.indexOf('data-testid="roi-currency-toggle"');
    const caption = html.indexOf('data-testid="roi-currency-caption"');
    const note = html.indexOf('data-testid="roi-rate-note"');
    const table = html.indexOf('data-testid="roi-table"');
    expect(controls).toBeGreaterThan(-1);
    expect(toggle).toBeGreaterThan(controls);
    expect(caption).toBeGreaterThan(toggle);
    expect(note).toBeGreaterThan(caption);
    expect(table).toBeGreaterThan(note);
  });

  it("puts the switch right after the range controls, in one group, and the caption outside it (D50)", () => {
    const html = render();
    const between = html.slice(
      html.indexOf('data-testid="audit-range-controls"'),
      html.indexOf('data-testid="roi-currency-toggle"'),
    );
    // Nothing but the end of the controls lies between the two: no caption, no note, no table.
    expect(between).not.toContain("roi-currency-caption");
    expect(between).not.toContain("roi-rate-note");
    expect(between).not.toContain("roi-table");
  });

  it("says All amounts are in USD. in a small grey caption on the range row", () => {
    const caption = element(render(), "roi-currency-caption");
    expect(caption?.text).toBe("All amounts are in USD.");
    expect(caption?.attrs).toMatch(/text-gray-\d+/);
    expect(caption?.attrs).toMatch(/text-(xs|sm)/);
  });

  it("says All amounts are in CAD. when the currency is CAD", () => {
    currency = "CAD";
    expect(element(render(), "roi-currency-caption")?.text).toBe("All amounts are in CAD.");
  });

  it("keeps the caption in every state, loading and error included", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    expect(element(render(), "roi-currency-caption")?.text).toBe("All amounts are in USD.");
    data = { numbers: undefined, breakdown: undefined, isLoading: false, error: new Error("x") };
    expect(element(render(), "roi-currency-caption")?.text).toBe("All amounts are in USD.");
    currency = "CAD";
    expect(element(render(), "roi-currency-caption")?.text).toBe("All amounts are in CAD.");
  });

  it("gives the controls the range of the URL, the page's setter and today as a Toronto day (§1.1)", () => {
    range = { from: "2026-11-01", to: "2026-11-30" };
    render();
    const props = controlsProps.at(-1)!;
    expect(props.range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(props.onChange).toBe(setRange);
    expect(props.today?.zoneName).toBe("America/Toronto");
  });
});

describe("the numbers it asks for", () => {
  it("passes the range of the URL to useRoiData", () => {
    range = { from: "2026-11-01", to: null };
    render();
    expect(dataCalls.at(-1)).toEqual({ from: "2026-11-01", to: null });
  });

  it("passes All time as it is", () => {
    render();
    expect(dataCalls.at(-1)).toEqual({ from: null, to: null });
  });

  it("passes the currency of the URL to useRoiData, USD and CAD", () => {
    render();
    expect(currencyCalls.at(-1)).toBe("USD");
    currency = "CAD";
    render();
    expect(currencyCalls.at(-1)).toBe("CAD");
  });
});

describe("the states (§1.4)", () => {
  it("Loading...: the card says it where the table would be, with no table and no numbers", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    const html = render();
    expect(element(html, "roi-loading")?.text).toBe("Loading...");
    expect(html).not.toContain('data-testid="roi-table"');
    expect(html).not.toContain("$0");
    expect(html).not.toContain("roi-row");
  });

  it("an error says Could not load the ROI. in red, with no table", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: false, error: new Error("boom") };
    const html = render();
    const message = element(html, "roi-message");
    expect(message?.text).toBe("Could not load the ROI.");
    expect(message?.attrs).toContain('role="alert"');
    expect(message?.attrs).toContain("text-red-600");
    expect(html).not.toContain('data-testid="roi-table"');
    expect(html).not.toContain("Loading...");
  });

  it("a range whose start is after its end says so, with no numbers", () => {
    isInverted = true;
    range = { from: "2026-11-30", to: "2026-11-01" };
    const html = render();
    expect(element(html, "roi-message")?.text).toBe("The start date is after the end date.");
    expect(html).not.toContain('data-testid="roi-table"');
    expect(html).not.toContain("roi-row");
  });

  it("the inverted range is told before an error and before loading, as on KPI and Audit", () => {
    isInverted = true;
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: new Error("x") };
    const html = render();
    expect(html).toContain("The start date is after the end date.");
    expect(html).not.toContain("Could not load the ROI.");
    expect(html).not.toContain("Loading...");
  });

  it("no live bleachers says No bleachers., in the table", () => {
    data.numbers = { rows: [], fallbackCount: 0 };
    const html = render();
    expect(html).toContain('data-testid="roi-table"');
    expect(element(html, "roi-empty")?.text).toBe("No bleachers.");
  });

  it("data draws the table and no message", () => {
    const html = render();
    expect(html).toContain('data-testid="roi-table"');
    expect(html).not.toContain('data-testid="roi-message"');
    expect(html).not.toContain('data-testid="roi-loading"');
    expect(html).not.toContain('data-testid="roi-empty"');
  });
});

describe("the table's order (D14, D24, D25)", () => {
  it("opens sorted by the bleacher number, ascending, whatever order the numbers arrive in", () => {
    expect(numbersOfRows(render())).toEqual(["10", "20", "30"]);
  });

  it("follows the sort of the tab's state", () => {
    currentSort = { key: "number", direction: "desc" };
    expect(numbersOfRows(render())).toEqual(["30", "20", "10"]);
  });

  it("hands the table the sort of the state and a handler", () => {
    currentSort = { key: "roi", direction: "asc" };
    render();
    expect(tableProps.at(-1)).toMatchObject({ sort: { key: "roi", direction: "asc" } });
    expect(typeof tableProps.at(-1)!.onSort).toBe("function");
  });

  it("a click on another column selects it with its first direction: Revenue from the largest", () => {
    expect(sortAfterClick(DEFAULT_ROI_SORT, "revenue")).toEqual({
      key: "revenue",
      direction: "desc",
    });
  });

  it("a click on the sorted column reverses it", () => {
    expect(sortAfterClick({ key: "revenue", direction: "desc" }, "revenue")).toEqual({
      key: "revenue",
      direction: "asc",
    });
    expect(sortAfterClick(DEFAULT_ROI_SORT, "number")).toEqual({
      key: "number",
      direction: "desc",
    });
  });

  it("a click on Bleacher from another column starts from the smallest", () => {
    expect(sortAfterClick({ key: "margin", direction: "desc" }, "number")).toEqual({
      key: "number",
      direction: "asc",
    });
  });
});

describe("the switch (D50)", () => {
  it("is given the currency of the URL and the hook's setter", () => {
    currency = "CAD";
    render();
    expect(toggleProps.at(-1)!.value).toBe("CAD");
    expect(toggleProps.at(-1)!.onChange).toBe(setCurrency);
  });

  it("is there in every state: loading, error and an inverted range too", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    expect(render()).toContain('data-testid="roi-currency-toggle"');
    data = { numbers: undefined, breakdown: undefined, isLoading: false, error: new Error("x") };
    expect(render()).toContain('data-testid="roi-currency-toggle"');
    isInverted = true;
    expect(render()).toContain('data-testid="roi-currency-toggle"');
  });

  it("a click asks the URL hook for the currency, and changes no sort and no range", () => {
    render();
    toggleProps.at(-1)!.onChange("CAD");
    expect(setCurrency).toHaveBeenCalledWith("CAD");
    expect(setSortSpy).not.toHaveBeenCalled();
    expect(setRange).not.toHaveBeenCalled();
  });

  it("hands the table the currency, so it writes $ or C$", () => {
    render();
    expect(tableProps.at(-1)!.currency).toBe("USD");
    currency = "CAD";
    render();
    expect(tableProps.at(-1)!.currency).toBe("CAD");
  });

  it("shows the table in CAD with C$ and in USD with $", () => {
    expect(render()).toContain("$3,895");
    expect(render()).not.toContain("C$3,895");
    currency = "CAD";
    expect(render()).toContain("C$3,895");
  });
});

describe("the standing line about the rate (D55)", () => {
  it("says the fixed rate, with the test id roi-rate-note", () => {
    expect(element(render(), "roi-rate-note")?.text).toBe(RATE_LINE);
  });

  it("is the same line in CAD", () => {
    currency = "CAD";
    expect(element(render(), "roi-rate-note")?.text).toBe(RATE_LINE);
  });

  it("is there while loading, after an error and for an inverted range", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    expect(element(render(), "roi-rate-note")?.text).toBe(RATE_LINE);
    data = { numbers: undefined, breakdown: undefined, isLoading: false, error: new Error("x") };
    expect(element(render(), "roi-rate-note")?.text).toBe(RATE_LINE);
    isInverted = true;
    expect(element(render(), "roi-rate-note")?.text).toBe(RATE_LINE);
  });

  it("is there with no amount converted: it does not hang on the count", () => {
    data.numbers!.fallbackCount = 0;
    expect(render()).toContain('data-testid="roi-rate-note"');
  });

  it("the old note about unavailable rates is gone, however many amounts were converted", () => {
    data.numbers!.fallbackCount = 3;
    const html = render();
    expect(html).not.toContain('data-testid="roi-note"');
    expect(html).not.toContain("because the exchange rates are not available");
  });
});

describe("Export to CSV (§1.5, D18)", () => {
  it("registers a file with the prefix roi, enabled when there are rows", () => {
    render();
    const [prefix, , disabled] = lastCsv();
    expect(prefix).toBe("roi");
    expect(disabled).toBe(false);
  });

  // D53: the file names its currency.
  it("names the currency of the table in the suffix: usd, and cad when CAD is shown", () => {
    render();
    expect(lastCsv()[3]).toBe("usd");
    currency = "CAD";
    render();
    expect(lastCsv()[3]).toBe("cad");
  });

  it("registers the suffix also when the file is disabled", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    currency = "CAD";
    render();
    expect(lastCsv()[2]).toBe(true);
    expect(lastCsv()[3]).toBe("cad");
  });

  it("is disabled while loading, whether or not rows are held", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    render();
    expect(lastCsv()[2]).toBe(true);
    // Loading is its own reason: it does not hang on the rows being empty.
    data = {
      numbers: { rows: [e11("a", 1)], fallbackCount: 0 },
      breakdown: BREAKDOWN,
      isLoading: true,
      error: undefined,
    };
    render();
    expect(lastCsv()[2]).toBe(true);
  });

  it("is disabled after an error, whether or not rows are held", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: false, error: new Error("x") };
    render();
    expect(lastCsv()[2]).toBe(true);
    // An error is its own reason: it does not hang on the rows being empty.
    data = {
      numbers: { rows: [e11("a", 1)], fallbackCount: 0 },
      breakdown: BREAKDOWN,
      isLoading: false,
      error: new Error("x"),
    };
    render();
    expect(lastCsv()[2]).toBe(true);
  });

  it("is disabled for an inverted range", () => {
    isInverted = true;
    render();
    expect(lastCsv()[2]).toBe(true);
  });

  it("is disabled with no rows", () => {
    data.numbers = { rows: [], fallbackCount: 0 };
    render();
    expect(lastCsv()[2]).toBe(true);
  });

  it("holds every row of the range, in the sort on the screen (opening sort: number, ascending)", () => {
    render();
    const csv = lastCsv()[1]();
    expect(csv.replace("﻿", "").split("\r\n")[0]).toBe("Bleacher,Revenue,Costs,Profit,ROI,Margin");
    expect(csvNumbers(csv)).toEqual(["10", "20", "30"]);
    expect(csv).toContain("10,3895,810,3085,380.86,79.20");
  });

  it("follows the sort of the tab's state, as the table does", () => {
    currentSort = { key: "number", direction: "desc" };
    const html = render();
    expect(numbersOfRows(html)).toEqual(["30", "20", "10"]);
    expect(csvNumbers(lastCsv()[1]())).toEqual(["30", "20", "10"]);
  });

  it("sorts the file by a number column the same way as the screen", () => {
    data.numbers = {
      rows: [
        row("a", 1, { revenueCents: 100 }),
        row("b", 2, { revenueCents: 300 }),
        row("c", 3, { revenueCents: 200 }),
      ],
      fallbackCount: 0,
    };
    currentSort = { key: "revenue", direction: "desc" };
    const html = render();
    expect(numbersOfRows(html)).toEqual(["2", "3", "1"]);
    expect(csvNumbers(lastCsv()[1]())).toEqual(["2", "3", "1"]);
  });
});

// docs/specs/accountant-roi-07-breakdown.md §2.5 and §5: a click on a Revenue or a Costs opens the
// modal of that bleacher and kind; the modal is the tab's state, and it is given the tab's data.
describe("the modal of a number (spec 07)", () => {
  const open = (row: RoiRowNumbers, kind: RoiBreakdownKind) => {
    render();
    tableProps.at(-1)!.onOpen(row, kind);
  };

  it("draws no modal while nothing is open", () => {
    const html = render();
    expect(html).not.toContain("roi-breakdown-stub");
    expect(modalProps).toHaveLength(0);
  });

  it("hands the table a handler for the click", () => {
    render();
    expect(typeof tableProps.at(-1)!.onOpen).toBe("function");
  });

  it("a click on a Revenue sets the open state to that bleacher's id and number, and revenue", () => {
    open(e11("bleacher-9", 77), "revenue");
    expect(setOpenSpy).toHaveBeenCalledTimes(1);
    expect(setOpenSpy).toHaveBeenCalledWith({
      bleacherId: "bleacher-9",
      number: 77,
      kind: "revenue",
    });
  });

  it("a click on a Costs sets the same with costs, and a bleacher with no number keeps null", () => {
    open(e11("bleacher-9", null), "costs");
    expect(setOpenSpy).toHaveBeenCalledWith({
      bleacherId: "bleacher-9",
      number: null,
      kind: "costs",
    });
  });

  it("a click changes no sort and no range", () => {
    open(e11("a", 20), "revenue");
    expect(setSortSpy).not.toHaveBeenCalled();
    expect(setRange).not.toHaveBeenCalled();
  });

  it("when a modal is open the tab draws it, for the bleacher and kind of the state", () => {
    currentOpen = { bleacherId: "bleacher-9", number: 77, kind: "costs" };
    const html = render();
    expect(html).toContain('data-testid="roi-breakdown-stub"');
    expect(modalProps).toHaveLength(1);
    expect(modalProps[0].bleacher).toEqual({ id: "bleacher-9", number: 77 });
    expect(modalProps[0].kind).toBe("costs");
  });

  it("gives the modal the data of the numbers, so it shows the range of the tab", () => {
    range = { from: "2026-11-01", to: "2026-11-30" };
    data.breakdown = { ...BREAKDOWN, range };
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    render();
    expect(modalProps[0].inputs).toBe(data.breakdown);
    expect(modalProps[0].inputs?.range).toEqual(dataCalls.at(-1));
  });

  it("closing it sets the open state back to nothing", () => {
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    render();
    modalProps[0].onClose();
    expect(setOpenSpy).toHaveBeenCalledTimes(1);
    expect(setOpenSpy).toHaveBeenCalledWith(null);
  });

  it("with nothing open again the modal is gone", () => {
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    expect(render()).toContain("roi-breakdown-stub");
    currentOpen = null;
    expect(render()).not.toContain("roi-breakdown-stub");
  });

  it("keeps the modal while the data loads again, with no inputs, so it can say Loading...", () => {
    data = { numbers: undefined, breakdown: undefined, isLoading: true, error: undefined };
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    const html = render();
    expect(html).toContain("roi-breakdown-stub");
    expect(modalProps.at(-1)!.inputs).toBeUndefined();
    expect(modalProps.at(-1)!.bleacher).toEqual({ id: "a", number: 20 });
  });

  it("the data hook is called once for each render, with the modal open or not", () => {
    render();
    expect(dataCalls).toHaveLength(1);
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    render();
    expect(dataCalls).toHaveLength(2);
  });

  it("the modal is drawn in the tab, after the table", () => {
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    const html = render();
    expect(html.indexOf("roi-breakdown-stub")).toBeGreaterThan(
      html.indexOf('data-testid="roi-table"'),
    );
    expect(html.indexOf("roi-breakdown-stub")).toBeGreaterThan(
      html.indexOf('data-testid="roi-tab"'),
    );
  });

  it("the rows of the table are as sorted as before, with a modal open", () => {
    currentOpen = { bleacherId: "a", number: 20, kind: "revenue" };
    expect(numbersOfRows(render())).toEqual(["10", "20", "30"]);
  });
});
