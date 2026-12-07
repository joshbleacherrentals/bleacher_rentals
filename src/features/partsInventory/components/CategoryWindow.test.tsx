import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("../db/categoriesDb", () => ({ createCategory: vi.fn(), renameCategory: vi.fn() }));

import {
  CategoryWindowBody,
  categoryWindowSaveLabel,
  categoryWindowTitle,
  type CategoryWindowMode,
} from "./CategoryWindow";

// docs/specs/parts-inventory-page.md §3.6: the window of "+ Create Category" and of the pencil.
const create: CategoryWindowMode = { kind: "create", initialName: "Spr" };
const edit: CategoryWindowMode = {
  kind: "edit",
  category: { id: "c1", name: "Jacks", isActive: true },
};
const noop = () => {};

function body(
  mode: CategoryWindowMode,
  over: Partial<React.ComponentProps<typeof CategoryWindowBody>> = {},
) {
  return renderToStaticMarkup(
    <CategoryWindowBody
      mode={mode}
      name={mode.kind === "edit" ? mode.category.name : mode.initialName}
      onNameChange={noop}
      error={null}
      saving={false}
      onCancel={noop}
      onSubmit={noop}
      {...over}
    />,
  );
}

describe("categoryWindowTitle and categoryWindowSaveLabel", () => {
  it("say Create Category and Add Category, or Edit Category and Save Changes", () => {
    expect(categoryWindowTitle(create)).toBe("Create Category");
    expect(categoryWindowSaveLabel(create)).toBe("Add Category");
    expect(categoryWindowTitle(edit)).toBe("Edit Category");
    expect(categoryWindowSaveLabel(edit)).toBe("Save Changes");
  });
});

describe("CategoryWindowBody", () => {
  it("has one field, Name, filled with the text typed in the list's search", () => {
    const html = body(create);
    expect(html).toContain("Name *");
    expect(html).toContain('value="Spr"');
    expect(html.match(/<input/g)).toHaveLength(1);
  });

  it("has Cancel and Add Category, and no note about renaming, on a new category", () => {
    const html = body(create);
    expect(html).toContain("Cancel");
    expect(html).toContain("Add Category");
    expect(html).not.toContain("This renames the category");
  });

  it("is filled with the stored name on an edit, and says it renames for every part", () => {
    const html = body(edit);
    expect(html).toContain('value="Jacks"');
    expect(html).toContain("Save Changes");
    expect(html).toContain("This renames the category for every part that uses it.");
  });

  it("has nothing else: no delete and no Active switch", () => {
    for (const mode of [create, edit]) {
      const html = body(mode);
      expect(html).not.toContain("Delete");
      expect(html).not.toContain("Active");
      expect(html).not.toContain('type="checkbox"');
    }
  });

  it("keeps Save disabled for an empty name and while saving", () => {
    const saveTag = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? "";
    expect(saveTag(body(create, { name: "   " }))).toContain('disabled=""');
    expect(saveTag(body(create, { saving: true }))).toContain('disabled=""');
    expect(saveTag(body(create))).not.toContain('disabled=""');
  });

  it("stops its submit from reaching the part form it is opened from", () => {
    // The window is drawn inside the part window's <form> in the React tree (a portal does not
    // change that), so an unstopped submit would also save the part. No hooks in the Body: it can
    // be called as a function and its <form> read as an element, with no browser.
    const onSubmit = vi.fn();
    const form = CategoryWindowBody({
      mode: create,
      name: "Spr",
      onNameChange: noop,
      error: null,
      saving: false,
      onCancel: noop,
      onSubmit,
    }) as React.ReactElement<{ onSubmit: (event: React.FormEvent) => void }>;
    expect(form.type).toBe("form");

    const event = {
      stopPropagation: vi.fn(),
      preventDefault: vi.fn(),
    } as unknown as React.FormEvent;
    form.props.onSubmit(event);

    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(event);
  });

  it("shows a refusal under the field", () => {
    const html = body(create, { error: 'Already in the list as "Jacks"' });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Already in the list as &quot;Jacks&quot;");
    expect(html).toContain('aria-invalid="true"');
  });
});
