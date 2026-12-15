import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The signing likelihood on the Contract tab. What it draws for a stored value and for a reader,
// and what Save and Clear do (saveSigningLikelihood). The popover itself opens on a click, so it is
// not in the static markup; the write is in changeSigningLikelihood.test.ts.
// Spec: docs/specs/signing-likelihood.md §3.3 and §4.

const mocks = vi.hoisted(() => ({
  changeSigningLikelihood: vi.fn(),
  errorToast: vi.fn(),
}));

vi.mock("../../db/changeSigningLikelihood", () => ({
  changeSigningLikelihood: (...args: unknown[]) => mocks.changeSigningLikelihood(...args),
}));
vi.mock("@/components/toasts/ErrorToast", () => ({
  createErrorToastNoThrow: (...args: unknown[]) => mocks.errorToast(...args),
}));

import {
  SigningLikelihoodButton,
  SigningLikelihoodForm,
  saveSigningLikelihood,
} from "./SigningLikelihoodButton";

const render = (value: number | null, canEdit: boolean) =>
  renderToStaticMarkup(<SigningLikelihoodButton eventId="ev-1" value={value} canEdit={canEdit} />);

beforeEach(() => {
  mocks.changeSigningLikelihood.mockReset();
  mocks.errorToast.mockReset();
});

describe("SigningLikelihoodButton", () => {
  it("is a bordered button for someone who may edit: Signing likelihood: 40%", () => {
    const html = render(40, true);
    expect(html).toMatch(/<button[^>]*>[^]*Signing likelihood: 40%[^]*<\/button>/);
    expect(html).toContain("border-gray-300");
  });

  it("shows a dash when the value is not set", () => {
    expect(render(null, true)).toContain("Signing likelihood: —");
    expect(render(null, false)).toContain("Signing likelihood: —");
  });

  it("shows 0% as 0%, not as not set", () => {
    expect(render(0, true)).toContain("Signing likelihood: 0%");
  });

  it("is plain text, no button, for someone who may not edit", () => {
    const html = render(40, false);
    expect(html).toContain("Signing likelihood: 40%");
    expect(html).not.toContain("<button");
  });
});

describe("saveSigningLikelihood", () => {
  it("saves a valid number and reports it saved", async () => {
    mocks.changeSigningLikelihood.mockResolvedValue(true);

    expect(await saveSigningLikelihood({ eventId: "ev-1", from: null, text: " 40 " })).toEqual({
      status: "saved",
    });
    expect(mocks.changeSigningLikelihood).toHaveBeenCalledWith({
      eventId: "ev-1",
      from: null,
      to: 40,
    });
  });

  it.each(["0", "100"])("accepts the edge %s", async (text) => {
    mocks.changeSigningLikelihood.mockResolvedValue(true);
    expect(await saveSigningLikelihood({ eventId: "ev-1", from: 5, text })).toEqual({
      status: "saved",
    });
  });

  it.each(["-1", "101", "37.5", "abc", "12abc", "", "  "])(
    "refuses %j with the message and writes nothing",
    async (text) => {
      expect(await saveSigningLikelihood({ eventId: "ev-1", from: 5, text })).toEqual({
        status: "invalid",
        message: "Enter a whole number from 0 to 100",
      });
      expect(mocks.changeSigningLikelihood).not.toHaveBeenCalled();
      expect(mocks.errorToast).not.toHaveBeenCalled();
    },
  );

  it("clears the value with null", async () => {
    mocks.changeSigningLikelihood.mockResolvedValue(true);

    expect(await saveSigningLikelihood({ eventId: "ev-1", from: 40, text: null })).toEqual({
      status: "saved",
    });
    expect(mocks.changeSigningLikelihood).toHaveBeenCalledWith({
      eventId: "ev-1",
      from: 40,
      to: null,
    });
  });

  it("shows only an error toast when the write fails, and says so", async () => {
    mocks.changeSigningLikelihood.mockRejectedValue(new Error("disk full"));

    expect(await saveSigningLikelihood({ eventId: "ev-1", from: null, text: "40" })).toEqual({
      status: "error",
    });
    expect(mocks.errorToast).toHaveBeenCalledWith(["disk full"]);
  });
});

describe("SigningLikelihoodForm (what the popover holds)", () => {
  const noop = () => {};
  const form = (overrides: Partial<Parameters<typeof SigningLikelihoodForm>[0]> = {}) =>
    renderToStaticMarkup(
      <SigningLikelihoodForm
        text=""
        touched={false}
        canClear={false}
        onTextChange={noop}
        onPreset={noop}
        onStep={noop}
        onClear={noop}
        onSubmit={noop}
        {...overrides}
      />,
    );

  it("draws the five quick buttons and the field with its stepper", () => {
    const html = form();
    for (const label of ["0%", "25%", "50%", "75%", "100%"]) {
      expect(html).toMatch(new RegExp(`<button[^>]*>${label}</button>`));
    }
    expect(html).toContain('aria-label="Increase by 1"');
    expect(html).toContain('aria-label="Decrease by 1"');
    expect(html).toContain("Signing likelihood (0–100)");
    expect(html).toMatch(/<label[^>]*for="signing-likelihood-input"/);
    expect(html).toContain('id="signing-likelihood-input"');
  });

  it("marks the quick button that matches the field as pressed, and only that one", () => {
    const html = form({ text: "50" });
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-pressed="true"[^>]*>50%<\/button>/);
  });

  it("presses nothing for a value that is not a quick button, or not a number", () => {
    expect(form({ text: "63" })).not.toContain('aria-pressed="true"');
    expect(form({ text: "abc" })).not.toContain('aria-pressed="true"');
    expect(form({ text: "" })).not.toContain('aria-pressed="true"');
  });

  it("shows the message for an entry that is touched and invalid", () => {
    const html = form({ text: "101", touched: true });
    expect(html).toContain("Enter a whole number from 0 to 100");
    expect(html).toContain('aria-invalid="true"');
  });

  it("shows no message before the first touch, nor for a valid number", () => {
    expect(form({ text: "", touched: false })).not.toContain("Enter a whole number");
    expect(form({ text: "40", touched: true })).not.toContain("Enter a whole number");
  });

  it("has no Save button: a pick is saved at once, a typed number with Enter", () => {
    expect(form({ text: "40", touched: true })).not.toMatch(/>Save</);
    expect(form({ canClear: true })).toMatch(/<button[^>]*>Clear<\/button>/);
  });

  it("disables Clear while there is nothing stored to clear", () => {
    expect(form({ canClear: false })).toMatch(/<button[^>]*disabled=""[^>]*>Clear<\/button>/);
    expect(form({ canClear: true })).not.toMatch(/<button[^>]*disabled=""[^>]*>Clear/);
  });
});
