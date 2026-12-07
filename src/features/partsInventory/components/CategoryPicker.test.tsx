import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const captured = vi.hoisted(() => ({ props: null as any }));

// The field is an EntitySearchSelect: its open list needs a browser, so it is replaced by a stand-in
// that keeps the props the picker gives it. What is under test is how the picker wires it.
vi.mock("@/components/EntitySearchSelect", () => ({
  EntitySearchSelect: (props: any) => {
    captured.props = props;
    return <div data-testid="entity-search-select" />;
  },
}));
vi.mock("../db/categoriesDb", () => ({ createCategory: vi.fn(), renameCategory: vi.fn() }));

import { CategoryPicker } from "./CategoryPicker";

// docs/specs/parts-inventory-page.md §3.6.
const categories = [
  { id: "c-wiring", name: "wiring", isActive: true },
  { id: "c-springs", name: "Springs", isActive: false },
  { id: "c-jacks", name: "Jacks", isActive: true },
  { id: "c-tires", name: "Tires", isActive: true },
];

function draw(value: string | null, onChange = vi.fn()) {
  renderToStaticMarkup(
    <CategoryPicker value={value} categories={categories} onChange={onChange} />,
  );
  return { props: captured.props, onChange };
}

beforeEach(() => {
  captured.props = null;
});

describe("CategoryPicker", () => {
  it("offers the active categories only, A to Z with the case ignored", () => {
    const { props } = draw(null);
    expect(props.items.map((c: any) => c.name)).toEqual(["Jacks", "Tires", "wiring"]);
  });

  it("has the create row, the empty texts and the search placeholder of the spec", () => {
    const { props } = draw(null);
    expect(props.createLabel).toBe("+ Create Category");
    expect(props.emptyLabel).toBe("No categories found.");
    expect(props.emptyCardLabel).toBe("Select category...");
    expect(props.placeholder).toBe("Search categories...");
  });

  it("selects nothing for an empty value, and the category of the value otherwise", () => {
    expect(draw(null).props.selected).toBeNull();
    expect(draw("c-tires").props.selected).toMatchObject({ id: "c-tires", name: "Tires" });
  });

  it("still shows a category that is switched off on the card, although the list does not offer it", () => {
    const { props } = draw("c-springs");
    expect(props.selected).toMatchObject({ id: "c-springs", name: "Springs", isActive: false });
    expect(props.items.some((c: any) => c.id === "c-springs")).toBe(false);
  });

  it("draws a category by its name, and searches by its name", () => {
    const { props } = draw(null);
    expect(props.renderPrimary(categories[2])).toBe("Jacks");
    expect(props.getSearchText(categories[2])).toBe("Jacks");
  });

  it("clears the value when the card is cleared", () => {
    const { props, onChange } = draw("c-jacks");
    props.onClear();
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("picks a category by its id", () => {
    const { props, onChange } = draw(null);
    props.onSelect(categories[3]);
    expect(onChange).toHaveBeenCalledWith("c-tires");
  });
});
