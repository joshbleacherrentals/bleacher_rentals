import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { mockHook } = vi.hoisted(() => ({ mockHook: vi.fn() }));

// The tab reads the local database and writes through it; both are stubbed. What is under test is
// what the tab draws for the rows it is given.
vi.mock("../hooks/useBudgets", () => ({ useBudgets: mockHook }));
vi.mock("../db/saveBudget", () => ({ saveBudget: vi.fn() }));

import { BudgetsTab } from "./BudgetsTab";

const render = () => renderToStaticMarkup(<BudgetsTab />);

const budgets = [
  { id: "1", year: 2026, currency: "USD", amount_cents: 1000050 },
  { id: "2", year: 2026, currency: "CAD", amount_cents: 1370000 },
  { id: "3", year: 2025, currency: "USD", amount_cents: 500000 },
];

beforeEach(() => {
  mockHook.mockReset();
});

describe("BudgetsTab", () => {
  it("shows a loading line while the local list is loading", () => {
    mockHook.mockReturnValue({ budgets: [], isLoading: true });
    expect(render()).toContain("Loading budgets");
  });

  it("says there are no budgets yet, and still offers Add Budget", () => {
    mockHook.mockReturnValue({ budgets: [], isLoading: false });
    const html = render();
    expect(html).toContain("No budgets yet.");
    expect(html).toContain("Add Budget");
  });

  it("draws a table with Year, Currency and Amount columns and one row per budget, in the order given", () => {
    mockHook.mockReturnValue({ budgets, isLoading: false });
    const html = render();
    for (const header of ["Year", "Currency", "Amount", "Actions"]) {
      expect(html, header).toContain(`>${header}<`);
    }
    expect(html.match(/<tr/g)).toHaveLength(4); // the header row and three budgets
    expect(html.indexOf("10,000.50")).toBeLessThan(html.indexOf("13,700.00"));
    expect(html.indexOf("13,700.00")).toBeLessThan(html.indexOf("5,000.00"));
  });

  it("shows each budget's year, currency and amount", () => {
    mockHook.mockReturnValue({ budgets, isLoading: false });
    const html = render();
    expect(html.match(/>2026</g)).toHaveLength(2);
    expect(html.match(/>2025</g)).toHaveLength(1);
    expect(html.match(/>USD</g)).toHaveLength(2);
    expect(html.match(/>CAD</g)).toHaveLength(1);
  });

  it("gives every row an Edit button that says which budget it is, and no delete button", () => {
    mockHook.mockReturnValue({ budgets, isLoading: false });
    const html = render();
    expect(html).toContain('aria-label="Edit 2026 USD budget"');
    expect(html).toContain('aria-label="Edit 2026 CAD budget"');
    expect(html).toContain('aria-label="Edit 2025 USD budget"');
    expect(html).not.toMatch(/delete|remove/i);
  });

  it("shows a dash for a budget with no amount", () => {
    mockHook.mockReturnValue({
      budgets: [{ id: "1", year: 2026, currency: "USD", amount_cents: null }],
      isLoading: false,
    });
    expect(render()).toContain(">—<");
  });
});
