import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuoteActionButtons } from "./QuoteActionButtons";

// There is no client renderer in this repo, so the bar is rendered to static markup: a disabled
// button carries a `disabled` attribute, which is what the user cannot click.

const base = {
  saving: false,
  taxBlock: null as "loading" | "error" | "country" | null,
  canSendDirectly: true,
  onCancel: vi.fn(),
  onSave: vi.fn(),
  onPreviewPdf: vi.fn(),
  onSendQuote: vi.fn(),
};

/** The opening tag of the button with this text, e.g. `<button ... disabled="">`. */
function buttonTag(html: string, text: string): string {
  const match = html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${text}`));
  if (!match) throw new Error(`no button with text "${text}" in: ${html}`);
  return match[0];
}

const isDisabled = (html: string, text: string) => /\sdisabled(=|\s|>)/.test(buttonTag(html, text));

describe("QuoteActionButtons", () => {
  it("leaves Save, Preview PDF and Send Quote usable when the tax is settled", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} />);
    expect(isDisabled(html, "Save")).toBe(false);
    expect(isDisabled(html, "Preview PDF")).toBe(false);
    expect(isDisabled(html, "Send Quote")).toBe(false);
    expect(html).not.toContain("Loading tax…");
  });

  it("disables every button that saves, and says 'Loading tax…', while the tax loads", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} taxBlock="loading" />);
    expect(isDisabled(html, "Save")).toBe(true);
    expect(isDisabled(html, "Preview PDF")).toBe(true);
    expect(isDisabled(html, "Send Quote")).toBe(true);
    expect(html).toContain("Loading tax…");
  });

  it("keeps Cancel usable while the tax loads", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} taxBlock="loading" />);
    expect(isDisabled(html, "Cancel")).toBe(false);
  });

  it("stays blocked, with a reason, when the tax failed to load", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} taxBlock="error" />);
    expect(isDisabled(html, "Save")).toBe(true);
    expect(isDisabled(html, "Preview PDF")).toBe(true);
    expect(isDisabled(html, "Send Quote")).toBe(true);
    expect(html).toContain('data-testid="tax-save-hint"');
    expect(html).not.toContain("Loading tax…");
  });

  it("stays blocked when the office and the address are in different countries", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} taxBlock="country" />);
    expect(isDisabled(html, "Save")).toBe(true);
  });

  it("still disables Save while a save is running", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} saving />);
    expect(isDisabled(html, "Saving...")).toBe(true);
  });

  it("does not offer Send Quote to a role that cannot send", () => {
    const html = renderToStaticMarkup(<QuoteActionButtons {...base} canSendDirectly={false} />);
    expect(html).not.toContain("Send Quote");
  });
});
