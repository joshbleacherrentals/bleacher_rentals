import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// docs/specs/accountant-roi-05-tab.md §1.2, §1.3, §2.1, §3, §4 and §6 (D13 to D17, D24).

// The (i) of a heading is the real InfoTooltip in the app; its text only shows on hover, so the test
// records what it is given and draws a marker where it sits.
const tips: { content: string; label: string }[] = [];
vi.mock("@/components/InfoTooltip", () => ({
  InfoTooltip: (props: { content: string; label: string }) => {
    tips.push({ content: props.content, label: props.label });
    return <span data-testid="roi-info" />;
  },
}));

import type { RoiBreakdownKind } from "../utils/roiBreakdown";
import type { RoiRowNumbers } from "../utils/roiNumbers";
import type { RoiSort } from "../utils/roiSort";
import { COSTS_HINT, MARGIN_HINT, PROFIT_HINT, REVENUE_HINT, ROI_HINT, RoiTable } from "./RoiTable";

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

const NUMBER_ASC: RoiSort = { key: "number", direction: "asc" };
const render = (
  rows: RoiRowNumbers[],
  sort: RoiSort = NUMBER_ASC,
  onSort = () => {},
  onOpen: (row: RoiRowNumbers, kind: RoiBreakdownKind) => void = () => {},
  currency: "USD" | "CAD" = "USD",
) =>
  renderToStaticMarkup(
    <RoiTable rows={rows} sort={sort} onSort={onSort} onOpen={onOpen} currency={currency} />,
  );

/** The body rows of the table: the bleacher number of the attribute and the text of each cell. */
function bodyRows(html: string) {
  return [...html.matchAll(/<tr[^>]*data-testid="roi-row"[^>]*>([^]*?)<\/tr>/g)].map((m) => {
    const number = m[0].match(/data-bleacher-number="([^"]*)"/)?.[1] ?? null;
    const cells = [...m[1].matchAll(/<td([^>]*)>([^]*?)<\/td>/g)].map((c) => ({
      attrs: c[1],
      text: c[2].replace(/<[^>]*>/g, ""),
    }));
    return { number, cells };
  });
}

/** Every element of a React tree with this test id, in the order they are drawn. */
function findAllByTestId(node: any, testId: string): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap((child) => findAllByTestId(child, testId));
  if (node.props?.["data-testid"] === testId) return [node];
  if (typeof node.type === "function") return findAllByTestId(node.type(node.props), testId);
  return findAllByTestId(node.props?.children, testId);
}

/** The first element of a React tree with this test id; components are called to see inside them. */
function findByTestId(node: any, testId: string): any {
  if (node == null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByTestId(child, testId);
      if (found) return found;
    }
    return null;
  }
  if (node.props?.["data-testid"] === testId) return node;
  if (typeof node.type === "function") return findByTestId(node.type(node.props), testId);
  return findByTestId(node.props?.children, testId);
}

beforeEach(() => {
  tips.length = 0;
});

describe("the headers (D14)", () => {
  it("are Bleacher, Revenue, Costs, Profit, ROI, Margin, in this order", () => {
    const html = render([e11("a", 1)]);
    const headers = [...html.matchAll(/<th[^>]*>.*?<span>([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(headers).toEqual(["Bleacher", "Revenue", "Costs", "Profit", "ROI", "Margin"]);
  });

  it("every header is a button with the test id of its key", () => {
    const html = render([e11("a", 1)]);
    for (const key of ["number", "revenue", "costs", "profit", "roi", "margin"]) {
      expect(html).toContain(`data-testid="roi-sort-${key}"`);
    }
  });

  it("the sorted header carries aria-sort, the others say none", () => {
    const html = render([e11("a", 1)], { key: "revenue", direction: "desc" });
    expect(html).toMatch(/<th[^>]*aria-sort="descending"[^>]*>.*?Revenue/);
    expect(html.match(/aria-sort="none"/g)).toHaveLength(5);
    const asc = render([e11("a", 1)], { key: "number", direction: "asc" });
    expect(asc).toMatch(/<th[^>]*aria-sort="ascending"[^>]*>.*?Bleacher/);
    expect(asc.match(/aria-sort="none"/g)).toHaveLength(5);
  });

  it("shows an arrow on the sorted column and the neutral arrow on the others", () => {
    const desc = render([e11("a", 1)], { key: "roi", direction: "desc" });
    // "arrow-up" must not be counted inside "arrow-up-down": the next character may not be a dash.
    expect(desc.match(/lucide-arrow-down(?![-\w])/g)).toHaveLength(1);
    expect(desc.match(/lucide-arrow-up-down/g)).toHaveLength(5);
    const asc = render([e11("a", 1)], NUMBER_ASC);
    expect(asc.match(/lucide-arrow-up(?![-\w])/g)).toHaveLength(1);
    expect(asc.match(/lucide-arrow-up-down/g)).toHaveLength(5);
  });

  it("a click on a header calls onSort with its key", () => {
    const keys: string[] = [];
    const tree = RoiTable({
      rows: [],
      sort: NUMBER_ASC,
      onSort: (key) => keys.push(key),
      onOpen: () => {},
      currency: "USD",
    });
    for (const key of ["number", "revenue", "costs", "profit", "roi", "margin"]) {
      findByTestId(tree, `roi-sort-${key}`).props.onClick();
    }
    expect(keys).toEqual(["number", "revenue", "costs", "profit", "roi", "margin"]);
  });
});

describe("the (i) of the headings (D17)", () => {
  it("sits next to Revenue, Costs, Profit, ROI and Margin, and not next to Bleacher", () => {
    render([e11("a", 1)]);
    expect(tips).toHaveLength(5);
    expect(tips.map((t) => t.content)).toEqual([
      REVENUE_HINT,
      COSTS_HINT,
      PROFIT_HINT,
      ROI_HINT,
      MARGIN_HINT,
    ]);
  });

  it("gives Revenue the text of spec 08 §2.4: a booking with no line items shares its contract amount without tax equally", () => {
    render([e11("a", 1)]);
    expect(tips[0].label).toBe("About Revenue");
    expect(tips[0].content).toBe(
      "What the bookings are expected to bring, counted in full on the day each booking starts. Every booking that is booked or has unsigned changes counts, whether it has been paid or not; payments are not used. Each bleacher of a booking earns the price of its type after the discount, without tax. A booking with no line items has no prices: its contract amount without tax is shared equally over all the bleachers attached to it, deleted ones included.",
    );
  });

  it("names each icon after its heading, for screen readers", () => {
    render([e11("a", 1)]);
    expect(tips.map((t) => t.label)).toEqual([
      "About Revenue",
      "About Costs",
      "About Profit",
      "About ROI",
      "About Margin",
    ]);
  });

  it("is outside the sort button, so a click on it does not sort", () => {
    const html = render([e11("a", 1)]);
    const buttons = [
      ...html.matchAll(/<button[^>]*data-testid="roi-sort-[a-z]+"[^>]*>[^]*?<\/button>/g),
    ];
    expect(buttons).toHaveLength(6);
    for (const [button] of buttons) expect(button).not.toContain("roi-info");
    expect(html.match(/data-testid="roi-info"/g)).toHaveLength(5);
  });
});

describe("the rows (D13, D14)", () => {
  it("is one row for each bleacher, in the order it is given (no sort of its own)", () => {
    const html = render([e11("b", 20), e11("a", 10), e11("c", 30)]);
    expect(bodyRows(html).map((r) => r.number)).toEqual(["20", "10", "30"]);
  });

  it("shows the bleacher number as a plain number, left-aligned", () => {
    const [first] = bodyRows(render([e11("a", 12)]));
    expect(first.cells[0].text).toBe("12");
    expect(first.cells[0].attrs).not.toContain("text-right");
  });

  it("shows the E11 row: $3,895, $810, $3,085, 380.86%, 79.20%", () => {
    const [first] = bodyRows(render([e11("a", 12)]));
    expect(first.cells.map((c) => c.text)).toEqual([
      "12",
      "$3,895",
      "$810",
      "$3,085",
      "380.86%",
      "79.20%",
    ]);
  });

  it("shows a minus sign for a negative value, $0 for zero, and -100.00% for ROI (E11)", () => {
    // Revenue 0 and costs 200: profit -200, ROI -100%, margin has no number.
    const lost = row("a", 8, { costsCents: 20000, profitCents: -20000, roi: -100 });
    expect(bodyRows(render([lost]))[0].cells.map((c) => c.text)).toEqual([
      "8",
      "$0",
      "$200",
      "-$200",
      "-100.00%",
      "—",
    ]);
  });

  it("shows $0, never -$0, for a value that rounds to zero from below", () => {
    const tiny = row("a", 1, { profitCents: -40, revenueCents: 0, costsCents: 40 });
    const cells = bodyRows(render([tiny]))[0].cells.map((c) => c.text);
    expect(cells[3]).toBe("$0");
    expect(cells.join(" ")).not.toContain("-$0");
  });

  it("shows a dash where ROI or Margin has no number (D15)", () => {
    // A bleacher with no payment, no tracker and no repair: a row of $0 and dashes.
    expect(bodyRows(render([row("a", 4)]))[0].cells.map((c) => c.text)).toEqual([
      "4",
      "$0",
      "$0",
      "$0",
      "—",
      "—",
    ]);
  });

  it("shows a dash for a bleacher with no number, and no number attribute (§5)", () => {
    const [first] = bodyRows(render([e11("a", null)]));
    expect(first.cells[0].text).toBe("—");
    expect(first.number).toBeNull();
  });

  it("right-aligns the five numbers, in digits of one width", () => {
    const [first] = bodyRows(render([e11("a", 12)]));
    for (const cell of first.cells.slice(1)) {
      expect(cell.attrs).toContain("text-right");
      expect(cell.attrs).toContain("tabular-nums");
    }
  });

  it("reads the sorted column darker than the others", () => {
    const [first] = bodyRows(render([e11("a", 12)], { key: "revenue", direction: "desc" }));
    const tone = (i: number) => first.cells[i].attrs;
    expect(tone(1)).toContain("text-darkBlue");
    expect(tone(1)).toContain("font-semibold");
    for (const i of [2, 3, 4, 5]) {
      expect(tone(i)).not.toContain("text-darkBlue");
      expect(tone(i)).toContain("text-gray-600");
    }
  });

  it("has no row link, no totals row and no pager", () => {
    const html = render([e11("a", 1), e11("b", 2)]);
    expect(html).not.toContain("<a ");
    // The header buttons are clickable; a body row is not.
    const rowTags = [...html.matchAll(/<tr[^>]*data-testid="roi-row"[^>]*>/g)].map((m) => m[0]);
    expect(rowTags).toHaveLength(2);
    for (const tag of rowTags) expect(tag).not.toContain("cursor-pointer");
    expect(html).not.toMatch(/total/i);
    expect(html).not.toContain("<tfoot");
  });
});

// docs/specs/accountant-roi-07-breakdown.md §2.4 and §5 (D32, D42): the Revenue number and the Costs
// number of each row are buttons that open the modal; no other cell is.
describe("the Revenue and Costs buttons (D32, D42)", () => {
  const tableOf = (
    rows: RoiRowNumbers[],
    onOpen: (r: RoiRowNumbers, k: RoiBreakdownKind) => void,
  ) => RoiTable({ rows, sort: NUMBER_ASC, onSort: () => {}, onOpen, currency: "USD" });

  it("every row has a Revenue button and a Costs button, with the test ids of the spec", () => {
    const html = render([e11("a", 1), e11("b", 2)]);
    expect(html.match(/data-testid="roi-open-revenue"/g)).toHaveLength(2);
    expect(html.match(/data-testid="roi-open-costs"/g)).toHaveLength(2);
  });

  it("each is a button of type button that says it opens a dialog", () => {
    const html = render([e11("a", 1)]);
    for (const testId of ["roi-open-revenue", "roi-open-costs"]) {
      const tag = html.match(new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? "";
      expect(tag).toContain('type="button"');
      expect(tag).toContain('aria-haspopup="dialog"');
    }
  });

  it("the button holds the text the cell had: $3,895 and $810", () => {
    const html = render([e11("a", 12)]);
    expect(html).toMatch(/<button[^>]*data-testid="roi-open-revenue"[^>]*>\$3,895<\/button>/);
    expect(html).toMatch(/<button[^>]*data-testid="roi-open-costs"[^>]*>\$810<\/button>/);
  });

  it("the cell text is the same as before, so the row still reads $3,895, $810, $3,085, 380.86%, 79.20%", () => {
    const [first] = bodyRows(render([e11("a", 12)]));
    expect(first.cells.map((c) => c.text)).toEqual([
      "12",
      "$3,895",
      "$810",
      "$3,085",
      "380.86%",
      "79.20%",
    ]);
  });

  it("looks like a link: a dotted underline, the pointer, darker on hover, in the colour of the column", () => {
    const html = render([e11("a", 1)]);
    for (const testId of ["roi-open-revenue", "roi-open-costs"]) {
      const tag = html.match(new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? "";
      expect(tag).toContain("underline");
      expect(tag).toContain("decoration-dotted");
      expect(tag).toContain("cursor-pointer");
      expect(tag).toMatch(/hover:text-/);
      // No colour of its own, so it keeps the one of its cell (grey, or dark blue when sorted).
      expect(tag).not.toMatch(/(?<!hover:)text-(gray|darkBlue|red|blue)/);
    }
  });

  it("a $0 cell is a button too (D42)", () => {
    const html = render([row("a", 4)]);
    expect(html).toMatch(/<button[^>]*data-testid="roi-open-revenue"[^>]*>\$0<\/button>/);
    expect(html).toMatch(/<button[^>]*data-testid="roi-open-costs"[^>]*>\$0<\/button>/);
  });

  it("a row of a bleacher with no number has them too", () => {
    expect(render([e11("a", null)])).toContain('data-testid="roi-open-revenue"');
  });

  it("no other cell is a button: the bleacher, Profit, ROI and Margin are plain text", () => {
    const html = render([e11("a", 12)]);
    const rowHtml = html.match(/<tr[^>]*data-testid="roi-row"[^>]*>([^]*?)<\/tr>/)![1];
    expect(rowHtml.match(/<button/g)).toHaveLength(2);
    const cells = [...rowHtml.matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map((c) => c[1]);
    expect(cells[0]).not.toContain("<button");
    for (const i of [3, 4, 5]) expect(cells[i]).not.toContain("<button");
  });

  it("the headings are still the only other buttons: six sort buttons, and nothing else clickable", () => {
    const html = render([e11("a", 1)]);
    expect(html.match(/<button/g)).toHaveLength(6 + 2);
  });

  it("a click on Revenue calls onOpen with the row and revenue; a click on Costs with the row and costs", () => {
    const calls: [RoiRowNumbers, RoiBreakdownKind][] = [];
    const a = e11("a", 10);
    const b = e11("b", 20);
    const tree = tableOf([a, b], (r, k) => calls.push([r, k]));
    const revenue = findAllByTestId(tree, "roi-open-revenue");
    const costs = findAllByTestId(tree, "roi-open-costs");
    expect(revenue).toHaveLength(2);
    expect(costs).toHaveLength(2);

    revenue[1].props.onClick();
    costs[0].props.onClick();
    revenue[0].props.onClick();
    expect(calls).toEqual([
      [b, "revenue"],
      [a, "costs"],
      [a, "revenue"],
    ]);
  });

  it("the row handed to onOpen is the row of the table, so the modal knows the bleacher's id and number", () => {
    const calls: RoiRowNumbers[] = [];
    const only = e11("bleacher-id-9", 77);
    findAllByTestId(
      tableOf([only], (r) => calls.push(r)),
      "roi-open-costs",
    )[0].props.onClick();
    expect(calls[0].bleacherId).toBe("bleacher-id-9");
    expect(calls[0].bleacherNumber).toBe(77);
  });

  it("opening changes nothing in the sort: a click does not call onSort", () => {
    const sorted: string[] = [];
    const tree = RoiTable({
      rows: [e11("a", 1)],
      sort: NUMBER_ASC,
      onSort: (key) => sorted.push(key),
      onOpen: () => {},
      currency: "USD",
    });
    findAllByTestId(tree, "roi-open-revenue")[0].props.onClick();
    expect(sorted).toEqual([]);
  });

  it("while the table has no rows there is nothing to click", () => {
    expect(render([])).not.toContain("roi-open-");
  });
});

describe("the card", () => {
  it("is the table's own card, which scrolls sideways inside itself", () => {
    const html = render([e11("a", 1)]);
    expect(html).toContain('data-testid="roi-table"');
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("rounded-xl");
  });
});

describe("the empty state (§1.4)", () => {
  it("says No bleachers. in one row across all six columns, and has no bleacher row", () => {
    const html = render([]);
    const cell = html.match(/<td[^>]*data-testid="roi-empty"[^>]*>([^<]*)<\/td>/);
    expect(cell).not.toBeNull();
    expect(cell![0]).toContain('colSpan="6"');
    expect(cell![1]).toBe("No bleachers.");
    expect(bodyRows(html)).toHaveLength(0);
  });

  it("still draws the headers", () => {
    expect(render([])).toContain('data-testid="roi-sort-roi"');
  });
});

// docs/specs/accountant-roi-09-currency-switch.md §1 (R31), §2.1 and §3 (E46) (D52): the table writes
// $ in USD and C$ in CAD; the percents are the same.
describe("the shown currency (D52)", () => {
  const cells = (currency: "USD" | "CAD", r: RoiRowNumbers) =>
    bodyRows(
      render(
        [r],
        NUMBER_ASC,
        () => {},
        () => {},
        currency,
      ),
    )[0].cells.map((c) => c.text);

  it("USD: $3,895, $810, $3,085, as before", () => {
    expect(cells("USD", e11("a", 7))).toEqual([
      "7",
      "$3,895",
      "$810",
      "$3,085",
      "380.86%",
      "79.20%",
    ]);
  });

  it("CAD: C$3,895, C$810, C$3,085, and the same percents", () => {
    expect(cells("CAD", e11("a", 7))).toEqual([
      "7",
      "C$3,895",
      "C$810",
      "C$3,085",
      "380.86%",
      "79.20%",
    ]);
  });

  it("CAD: a loss is -C$200, nothing is C$0, and a value that rounds to 0 has no sign", () => {
    const lost = row("a", 8, { costsCents: 20000, profitCents: -20000, roi: -100 });
    expect(cells("CAD", lost)).toEqual(["8", "C$0", "C$200", "-C$200", "-100.00%", "—"]);
    const tiny = row("a", 1, { profitCents: -40, revenueCents: 0, costsCents: 40 });
    const out = cells("CAD", tiny);
    expect(out[3]).toBe("C$0");
    expect(out.join(" ")).not.toContain("-C$0");
  });

  it("the buttons of Revenue and Costs carry the amount in the shown currency", () => {
    const html = render(
      [e11("a", 7)],
      NUMBER_ASC,
      () => {},
      () => {},
      "CAD",
    );
    expect(html).toMatch(/data-testid="roi-open-revenue"[^>]*>C\$3,895</);
    expect(html).toMatch(/data-testid="roi-open-costs"[^>]*>C\$810</);
  });
});
