import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/components/providers/SystemProvider", () => ({ db: {} }));
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  typedExecute: vi.fn(),
  typedGetAll: vi.fn(),
  useTypedQuery: () => ({ data: [] }),
}));

import { ModelSelect } from "./ModelSelect";

// docs/specs/bleacher-models-and-asset-value.md §3.2: a select of the models with a + button that
// adds one. The select is rendered on the server (its list opens only after a click, which the
// repo cannot simulate without jsdom); what is under test is the closed select and the button.

const models = [
  { id: "m1", name: "BR7-100" },
  { id: "m2", name: "TSP15-450" },
];

function render(props: { value: string | null; canAdd: boolean }) {
  return renderToStaticMarkup(
    <ModelSelect models={models} value={props.value} onChange={() => {}} canAdd={props.canAdd} />,
  );
}

describe("ModelSelect", () => {
  it("shows the name of the chosen model", () => {
    const markup = render({ value: "m2", canAdd: true });
    expect(markup).toContain("TSP15-450");
  });

  it("shows the placeholder when the bleacher has no model", () => {
    expect(render({ value: null, canAdd: true })).toContain("Select model (optional)");
  });

  it("shows the placeholder, not a wrong name, when the model has not synced yet", () => {
    const markup = render({ value: "not-synced-yet", canAdd: true });
    expect(markup).toContain("Select model (optional)");
    expect(markup).not.toContain("BR7-100");
  });

  it("has the + button titled Add model when the form can be edited", () => {
    const markup = render({ value: null, canAdd: true });
    expect(markup).toContain('data-testid="add-model-button"');
    expect(markup).toContain('title="Add model"');
  });

  it("has no + button when the form cannot be edited", () => {
    expect(render({ value: null, canAdd: false })).not.toContain("add-model-button");
  });

  it("does not show the add row until + is pressed", () => {
    expect(render({ value: null, canAdd: true })).not.toContain("add-model-row");
  });
});
