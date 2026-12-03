import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { mockHook } = vi.hoisted(() => ({ mockHook: vi.fn() }));

// The tab reads the local database and writes through it; both are stubbed. What is under test is
// what the tab draws for the rows it is given.
vi.mock("../hooks/useDamageCategories", () => ({ useDamageCategories: mockHook }));
vi.mock("../db/damageCategoriesDb", () => ({ setDamageCategoryActive: vi.fn() }));
vi.mock("../db/saveDamageCategory", () => ({ saveDamageCategory: vi.fn() }));

import { DamageCategoriesTab } from "./DamageCategoriesTab";

const render = () => renderToStaticMarkup(<DamageCategoriesTab />);

beforeEach(() => {
  mockHook.mockReset();
});

describe("DamageCategoriesTab", () => {
  it("shows a loading line while the local list is loading", () => {
    mockHook.mockReturnValue({ categories: [], isLoading: true });
    expect(render()).toContain("Loading damage categories");
  });

  it("says there are no categories yet, and still offers Add Category", () => {
    mockHook.mockReturnValue({ categories: [], isLoading: false });
    const html = render();
    expect(html).toContain("No damage categories yet.");
    expect(html).toContain("Add Category");
  });

  it("draws a table with Name and Status columns and one row per category, in the order given", () => {
    mockHook.mockReturnValue({
      categories: [
        { id: "1", name: "Jacks", is_active: 1 },
        { id: "2", name: "Tires", is_active: 1 },
        { id: "3", name: "Wiring", is_active: 0 },
      ],
      isLoading: false,
    });
    const html = render();
    expect(html).toContain(">Name<");
    expect(html).toContain(">Status<");
    expect(html.indexOf("Jacks")).toBeLessThan(html.indexOf("Tires"));
    expect(html.indexOf("Tires")).toBeLessThan(html.indexOf("Wiring"));
  });

  it("marks each category Active or Inactive, with the inactive one kept in the list", () => {
    mockHook.mockReturnValue({
      categories: [
        { id: "1", name: "Tires", is_active: 1 },
        { id: "2", name: "Wiring", is_active: 0 },
      ],
      isLoading: false,
    });
    const html = render();
    expect(html.match(/>Active</g)).toHaveLength(1);
    expect(html.match(/>Inactive</g)).toHaveLength(1);
  });

  it("offers Deactivate on an active category and Reactivate on an inactive one — never Delete", () => {
    mockHook.mockReturnValue({
      categories: [
        { id: "1", name: "Tires", is_active: 1 },
        { id: "2", name: "Wiring", is_active: 0 },
      ],
      isLoading: false,
    });
    const html = render();
    expect(html.match(/>Deactivate</g)).toHaveLength(1);
    expect(html.match(/>Reactivate</g)).toHaveLength(1);
    expect(html).not.toMatch(/delete/i);
  });

  it("gives every row an Edit button, the inactive ones included", () => {
    mockHook.mockReturnValue({
      categories: [
        { id: "1", name: "Tires", is_active: 1 },
        { id: "2", name: "Wiring", is_active: 0 },
      ],
      isLoading: false,
    });
    expect(render().match(/aria-label="Edit /g)).toHaveLength(2);
  });

  it("treats an empty is_active flag as active", () => {
    mockHook.mockReturnValue({
      categories: [{ id: "1", name: "Tires", is_active: null }],
      isLoading: false,
    });
    const html = render();
    expect(html).toContain(">Active<");
    expect(html).toContain(">Deactivate<");
  });
});
