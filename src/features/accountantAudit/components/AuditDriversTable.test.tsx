import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// docs/specs/accountant-audit-05-drivers-table.md §2.3, §4 (D16-D19, R2, R5, R22, R24, R25) and
// accountant-audit-06-weeks-under-driver.md §1 (D1, D6, D7, D8, D13).
const router = { push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import type { AuditDriverRow } from "../utils/auditDriverRows";
import type { AuditSort } from "../utils/auditSort";
import type { AuditWeek } from "../utils/auditWeeks";
import { AuditDriversTable } from "./AuditDriversTable";

const row = (id: string, over: Partial<AuditDriverRow> = {}): AuditDriverRow => ({
  driverUuid: id,
  firstName: "Ann",
  lastName: "Lee",
  distanceMeters: 34400,
  driveMinutes: 125,
  payCurrency: "USD",
  tripCount: 7,
  subtotalCents: 123400,
  paidCents: 50000,
  weeks: [week("g1")],
  ...over,
});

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

const SUBTOTAL_DESC: AuditSort = { key: "subtotal", direction: "desc" };
const NONE: ReadonlySet<string> = new Set();
const render = (
  rows: AuditDriverRow[],
  sort: AuditSort = SUBTOTAL_DESC,
  empty = "No driver data for this range.",
  open: ReadonlySet<string> = NONE,
) =>
  renderToStaticMarkup(
    <AuditDriversTable
      rows={rows}
      sort={sort}
      onSort={() => {}}
      openDrivers={open}
      onToggle={() => {}}
      emptyMessage={empty}
    />,
  );

beforeEach(() => router.push.mockReset());

describe("the headers", () => {
  it("are Driver, Distance, Drive Time, Trips, Trips Subtotal, Paid: no Pay, no # (D1, D18)", () => {
    const html = render([row("d1")]);
    const headers = [...html.matchAll(/<th[^>]*>.*?<span>([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(headers).toEqual([
      "Driver",
      "Distance",
      "Drive Time",
      "Trips",
      "Trips Subtotal",
      "Paid",
    ]);
    expect(html).not.toContain(">#<");
    expect(html).not.toContain(">Pay<");
  });

  it("every header is a button (D19)", () => {
    const html = render([row("d1")]);
    for (const key of ["driver", "distance", "time", "trips", "subtotal", "paid"]) {
      expect(html).toContain(`data-testid="audit-sort-${key}"`);
    }
    // The six headers, and the chevron button of the row.
    expect(html.match(/data-testid="audit-sort-/g)).toHaveLength(6);
  });

  it("the sorted header carries aria-sort, the others none (R22)", () => {
    const html = render([row("d1")], { key: "subtotal", direction: "desc" });
    expect(html).toMatch(/<th[^>]*aria-sort="descending"[^>]*>.*?Trips Subtotal/);
    expect(html.match(/aria-sort="none"/g)).toHaveLength(5);
    const asc = render([row("d1")], { key: "driver", direction: "asc" });
    expect(asc).toMatch(/<th[^>]*aria-sort="ascending"[^>]*>.*?Driver/);
  });

  it("shows an arrow on the sorted column and the both-ways icon on the others", () => {
    const html = render([row("d1")], { key: "subtotal", direction: "desc" });
    expect(html.match(/lucide-arrow-down/g)).toHaveLength(1);
    expect(html.match(/lucide-arrow-up-down/g)).toHaveLength(5);
  });

  it("a click on a header calls onSort with its key", () => {
    const keys: string[] = [];
    const t: any = AuditDriversTable({
      rows: [],
      sort: SUBTOTAL_DESC,
      onSort: (k) => keys.push(k),
      openDrivers: NONE,
      onToggle: () => {},
      emptyMessage: "",
    });
    // The header cells are the six children of the first table row: each gets the sort key it
    // stands for and the table's onSort, which it calls on a click.
    const headerRow =
      t.props.children.props.children.props.children[0].props.children.props.children;
    expect(headerRow.map((th: any) => th.props.sortKey)).toEqual([
      "driver",
      "distance",
      "time",
      "trips",
      "subtotal",
      "paid",
    ]);
    for (const th of headerRow) th.props.onSort(th.props.sortKey);
    expect(keys).toEqual(["driver", "distance", "time", "trips", "subtotal", "paid"]);
  });
});

describe("the cells (R24, R25)", () => {
  it("shows the name as plain text, not a link to the driver page", () => {
    const html = render([row("d1")]);
    expect(html).toContain(">Ann Lee</span>");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("driver=d1");
  });

  it("carries the driver id on the row, for the tests that open the driver page by its URL", () => {
    expect(render([row("d1")])).toMatch(/data-testid="audit-driver-row"[^>]*data-driver-uuid="d1"/);
  });

  it("shows Unknown Driver for a driver with no name", () => {
    expect(render([row("d1", { firstName: null, lastName: null })])).toContain("Unknown Driver");
    expect(render([row("d1", { firstName: "Ann", lastName: null })])).toContain(">Ann<");
  });

  it("shows the distance in kilometres, then miles, in one cell", () => {
    expect(render([row("d1", { distanceMeters: 34400 })])).toContain("34.4 km/21.4 mi");
    expect(render([row("d1", { distanceMeters: 27726000 })])).toContain("27726.0 km/17228.2 mi");
    expect(render([row("d1", { distanceMeters: 0 })])).toContain("0.0 km/0.0 mi");
  });

  it("shows the drive time as 2h 5m, 45m, 2h or a dash", () => {
    expect(render([row("d1", { driveMinutes: 125 })])).toContain(">2h 5m<");
    expect(render([row("d1", { driveMinutes: 45 })])).toContain(">45m<");
    expect(render([row("d1", { driveMinutes: 120 })])).toContain(">2h<");
    expect(render([row("d1", { driveMinutes: 0 })])).toContain(">—<");
  });

  it("shows the trips as a plain number", () => {
    expect(render([row("d1", { tripCount: 7 })])).toContain(">7<");
  });

  it("shows Trips Subtotal and Paid with the driver's currency (D6, D17)", () => {
    const usd = render([
      row("d1", { subtotalCents: 123400, paidCents: 50000, payCurrency: "USD" }),
    ]);
    expect(usd).toContain("$1,234.00 USD");
    expect(usd).toContain("$500.00 USD");
    const cad = render([row("d1", { subtotalCents: 56700, paidCents: 0, payCurrency: "CAD" })]);
    expect(cad).toContain("$567.00 CAD");
    expect(cad).toContain("$0.00 CAD");
  });

  it("keeps the order of the rows it is given", () => {
    const html = render([row("a", { firstName: "Zed" }), row("b", { firstName: "Amy" })]);
    expect(html.indexOf("Zed")).toBeLessThan(html.indexOf("Amy"));
  });
});

describe("a row (spec 06 D7)", () => {
  it("has the pointer cursor and the hover", () => {
    const html = render([row("d1")]);
    expect(html).toContain("cursor-pointer");
    expect(html).toContain("hover:bg-gray-50");
  });

  function rowOf(rows: AuditDriverRow[], onToggle: (id: string) => void = () => {}) {
    const t: any = AuditDriversTable({
      rows,
      sort: SUBTOTAL_DESC,
      onSort: () => {},
      openDrivers: NONE,
      onToggle,
      emptyMessage: "",
    });
    const tbody = t.props.children.props.children.props.children[1];
    const fragment = tbody.props.children[0][0]; // the first driver's <Fragment>
    return fragment.props.children[0]; // its <tr>
  }

  it("a click on the row asks to toggle the driver, and does not leave the page", () => {
    const toggled: string[] = [];
    const tr = rowOf([row("d1")], (id) => toggled.push(id));
    tr.props.onClick({ target: { closest: () => null } });
    expect(toggled).toEqual(["d1"]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("a click that already hit the name link or the chevron button is not handled twice", () => {
    const toggled: string[] = [];
    const tr = rowOf([row("d1")], (id) => toggled.push(id));
    tr.props.onClick({ target: { closest: () => ({}) } });
    expect(toggled).toEqual([]);
  });

  it("a click that lands on a link or a button inside the row is not handled twice", () => {
    const toggled: string[] = [];
    const tr = rowOf([row("d1")], (id) => toggled.push(id));
    tr.props.onClick({
      target: { closest: (selector: string) => (selector === "a, button" ? {} : null) },
    });
    expect(toggled).toEqual([]);
  });
});

describe("the chevron and the weeks (spec 06 D7, D8)", () => {
  const OPEN: ReadonlySet<string> = new Set(["d1"]);

  it("is closed: the chevron says Show, aria-expanded is false and no weeks are drawn", () => {
    const html = render([row("d1")]);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-label="Show weeks of Ann Lee"');
    expect(html).not.toContain('data-testid="audit-weeks-panel"');
    expect(html).toContain("lucide-chevron-right");
  });

  it("is open: the chevron says Hide, aria-expanded is true and the weeks sit under the row", () => {
    const html = render([row("d1")], SUBTOTAL_DESC, "", OPEN);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="Hide weeks of Ann Lee"');
    expect(html).toContain("lucide-chevron-down");
    expect(html.indexOf('data-testid="audit-driver-row"')).toBeLessThan(
      html.indexOf('data-testid="audit-weeks-panel"'),
    );
    expect(html).toContain('colSpan="6"');
  });

  it("lets two drivers be open at once, and leaves the others closed", () => {
    const html = render(
      [row("d1"), row("d2", { firstName: "Bob" }), row("d3", { firstName: "Cy" })],
      SUBTOTAL_DESC,
      "",
      new Set(["d1", "d3"]),
    );
    expect(html.match(/data-testid="audit-weeks-panel"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Show weeks of Bob Lee"');
  });

  it("the chevron is a real button that toggles by itself", () => {
    const toggled: string[] = [];
    const t: any = AuditDriversTable({
      rows: [row("d1")],
      sort: SUBTOTAL_DESC,
      onSort: () => {},
      openDrivers: NONE,
      onToggle: (id) => toggled.push(id),
      emptyMessage: "",
    });
    const tbody = t.props.children.props.children.props.children[1];
    const tr = tbody.props.children[0][0].props.children[0];
    const button = tr.props.children[0].props.children.props.children[0];
    expect(button.type).toBe("button");
    button.props.onClick();
    expect(toggled).toEqual(["d1"]);
  });
});

describe("the empty state", () => {
  it("shows the message it is given, in one cell across the table, and no rows", () => {
    const html = render([], SUBTOTAL_DESC, "No driver found.");
    expect(html).toContain('data-testid="audit-drivers-empty"');
    expect(html).toContain("No driver found.");
    expect(html).toContain('colSpan="6"');
    expect(html).not.toContain('data-testid="audit-driver-row"');
  });

  it("shows no message when there are rows", () => {
    expect(render([row("d1")])).not.toContain('data-testid="audit-drivers-empty"');
  });
});

describe("the look", () => {
  it("left-aligns the Driver header and right-aligns the five number headers", () => {
    const html = render([row("d1")]);
    const classes = [...html.matchAll(/<th[^>]*class="([^"]*)"/g)].map((m) => m[1]);
    expect(classes).toHaveLength(6);
    expect(classes[0]).toContain("text-left");
    for (const c of classes.slice(1)) expect(c).toContain("text-right");
  });

  it("puts the initials beside each name, hidden from screen readers", () => {
    const html = render([row("d1", { firstName: "Matt", lastName: "Pilcher" })]);
    expect(html).toMatch(/<span[^>]*aria-hidden="true"[^>]*data-initials="MP"[^>]*><\/span>/);
  });

  it("keeps the text of the name cell to the name alone, so the initials are not copied or tested as text", () => {
    const html = render([row("d1", { firstName: "Matt", lastName: "Pilcher" })]);
    const nameCell = html.match(/<td class="px-5 py-3">(.*?)<\/td>/)?.[1] ?? "";
    // The chevron button holds an icon only, so the cell's text is still the name alone.
    expect(nameCell.replace(/<[^>]+>/g, "")).toBe("Matt Pilcher");
  });

  it("right-aligns the number cells and darkens only the column the rows are sorted by", () => {
    const html = render([row("d1")], { key: "subtotal", direction: "desc" });
    const cells = [...html.matchAll(/<td class="([^"]*)"/g)].map((m) => m[1]);
    // The name cell has no number class; the five others are numbers.
    const numbers = cells.filter((c) => c.includes("text-right"));
    expect(numbers).toHaveLength(5);
    expect(numbers.filter((c) => c.includes("text-darkBlue"))).toHaveLength(1);
    expect(numbers[3]).toContain("text-darkBlue"); // Trips Subtotal is the sorted column
  });
});

describe("the totals under Trips Subtotal and Paid (D6)", () => {
  const totalOf = (html: string, key: "subtotal" | "paid") =>
    html.match(new RegExp(`data-testid="audit-${key}-total"[^>]*>([^<]*)<`))?.[1] ?? null;

  it("sum the rows in whole dollars under each header", () => {
    const html = render([
      row("a", { subtotalCents: 123400, paidCents: 100000 }),
      row("b", { subtotalCents: 56700, paidCents: 0 }),
      row("c", { subtotalCents: 100, paidCents: 100 }),
    ]);
    expect(totalOf(html, "subtotal")).toBe("$1,802");
    // 100,000 + 0 + 100 cents = $1,001.00
    expect(totalOf(html, "paid")).toBe("$1,001");
  });

  it("keep the two currencies apart, USD first, as the Subtotal header does", () => {
    const html = render([
      row("a", { subtotalCents: 123400, paidCents: 3000, payCurrency: "USD" }),
      row("b", { subtotalCents: 56700, paidCents: 56700, payCurrency: "CAD" }),
      row("c", { subtotalCents: 100000, paidCents: 0, payCurrency: "CAD" }),
    ]);
    expect(totalOf(html, "subtotal")).toBe("$1,234 + C$1,567");
    expect(totalOf(html, "paid")).toBe("$30 + C$567");
  });

  it("add up only the rows it is given, so a search narrows them", () => {
    const all = [row("a", { subtotalCents: 100000 }), row("b", { subtotalCents: 50000 })];
    expect(totalOf(render(all), "subtotal")).toBe("$1,500");
    expect(totalOf(render(all.slice(1)), "subtotal")).toBe("$500");
  });

  it("are $0 when there are no rows", () => {
    const html = render([], SUBTOTAL_DESC, "No driver found.");
    expect(totalOf(html, "subtotal")).toBe("$0");
    expect(totalOf(html, "paid")).toBe("$0");
  });

  it("sit in the header cell, below the sort button and not inside it", () => {
    const html = render([row("d1")]);
    for (const key of ["subtotal", "paid"] as const) {
      const th =
        html.match(new RegExp(`<th[^>]*>(?:(?!<\\/th>).)*audit-sort-${key}.*?<\\/th>`))?.[0] ?? "";
      expect(th).toContain(`data-testid="audit-${key}-total"`);
      const button = th.match(/<button.*?<\/button>/)?.[0] ?? "";
      expect(button).not.toContain(`audit-${key}-total`);
    }
  });

  it("are only under those two: the other headers carry no total", () => {
    const html = render([row("d1")]);
    expect(html.match(/data-testid="audit-[a-z]+-total"/g)).toHaveLength(2);
  });

  it("are told apart from the row amounts by a title that says what they are", () => {
    const html = render([row("d1")]);
    expect(html).toMatch(
      /title="Total of the Trips Subtotal of the drivers listed"[^>]*data-testid/,
    );
    expect(html).toMatch(/title="Total paid for the drivers listed"[^>]*data-testid/);
  });
});
