import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/components/providers/SystemProvider", () => ({ db: {} }));
vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: () => undefined,
  typedExecute: vi.fn(),
  typedGetAll: vi.fn(),
  useTypedQuery: () => ({ data: [] }),
}));
// Children that need the Clerk or PowerSync providers: the fields under test do not.
vi.mock("./dropdowns/selectRowsDropDown", () => ({ default: () => null }));
vi.mock("./dropdowns/selectLinxupDeviceDropDown", () => ({ default: () => null }));
vi.mock("@/features/manageTeam/components/inputs/FileUploadInput", () => ({
  FileUploadInput: () => null,
}));

import { BleacherFormFields } from "./BleacherFormFields";
import type { BleacherFormState } from "../hooks/useBleacherForm";

// docs/specs/bleacher-models-and-asset-value.md §3.2: the fields Model (after Manufacturer) and
// Asset Value (USD) (after GVWR) of the Add and Edit sheets, which share this component.

const state: BleacherFormState = {
  bleacherNumber: 26,
  rows: 15,
  seats: 450,
  bleacherTypeUuid: null,
  storageLocationUuid: null,
  zoneUuid: null,
  linxupDeviceId: null,
  manufacturer: "Century Industries",
  vinNumber: null,
  tagNumber: null,
  hitchType: null,
  trailerHeightFt: null,
  trailerHeightIn: null,
  trailerLengthFt: null,
  trailerLengthIn: null,
  openingDirection: null,
  gvwr: 14000,
  nvisPdfPath: null,
  modelUuid: "m2",
  assetValue: "64000.50",
};

const models = [
  { id: "m1", name: "BR7-100" },
  { id: "m2", name: "TSP15-450" },
];

function render(overrides: Partial<BleacherFormState> = {}, canAddModel = true) {
  return renderToStaticMarkup(
    <BleacherFormFields
      state={{ ...state, ...overrides }}
      setField={() => {}}
      bleacherTypes={[]}
      zones={[]}
      storageLocations={[]}
      models={models}
      canAddModel={canAddModel}
      isTakenNumber={false}
      numberLoading={false}
    />,
  );
}

describe("BleacherFormFields: Model and Asset Value", () => {
  it("has the labels Model and Asset Value (USD)", () => {
    const markup = render();
    expect(markup).toContain(">Model<");
    expect(markup).toContain(">Asset Value (USD)<");
  });

  it("shows the chosen model's name in the model select", () => {
    const markup = render();
    expect(markup).toContain('data-field="model"');
    expect(markup).toContain("TSP15-450");
    expect(markup).not.toContain("Select model (optional)");
  });

  it("shows the typed Asset Value text in a text input with a dollar sign in front", () => {
    const markup = render();
    expect(markup).toMatch(/<input[^>]*data-field="asset-value"[^>]*value="64000.50"/);
    expect(markup).toMatch(/<input[^>]*data-field="asset-value"[^>]*inputMode="decimal"/);
    expect(markup).toContain(">$<");
  });

  it("shows an empty input for a bleacher with no value", () => {
    expect(render({ assetValue: "" })).toMatch(/<input[^>]*data-field="asset-value"[^>]*value=""/);
  });

  it("keeps the + button for a form that can add a model and drops it otherwise", () => {
    expect(render({}, true)).toContain("add-model-button");
    expect(render({}, false)).not.toContain("add-model-button");
  });

  it("puts Model after Manufacturer and Asset Value after GVWR", () => {
    const markup = render();
    const at = (text: string) => markup.indexOf(text);
    expect(at(">Manufacturer<")).toBeGreaterThan(-1);
    expect(at(">Model<")).toBeGreaterThan(at(">Manufacturer<"));
    expect(at(">VIN Number<")).toBeGreaterThan(at(">Model<"));
    expect(at(">Asset Value (USD)<")).toBeGreaterThan(at(">GVWR (lbs)<"));
  });
});
