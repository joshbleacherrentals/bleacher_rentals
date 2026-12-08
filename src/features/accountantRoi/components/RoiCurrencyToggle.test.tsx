import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import { RoiCurrencyToggle } from "./RoiCurrencyToggle";

// docs/specs/accountant-roi-09-currency-switch.md §2.3 and §5 (D50): a group of two buttons, USD and
// CAD, the pressed one filled; a click on the other one asks for it, a click on the pressed one does
// nothing. This project has no DOM test environment, so a click is the handler of the button.

type Found = { props: Record<string, unknown> };

/** Every element of the tree the component returns, with the given test id. */
function findByTestId(node: ReactNode, testId: string, found: Found[] = []): Found[] {
  if (Array.isArray(node)) {
    for (const child of node) findByTestId(child, testId, found);
  } else if (node && typeof node === "object" && "props" in node) {
    const element = node as ReactElement<Record<string, unknown>>;
    if (element.props["data-testid"] === testId) found.push({ props: element.props });
    findByTestId(element.props.children as ReactNode, testId, found);
  }
  return found;
}

const tree = (value: "USD" | "CAD", onChange = vi.fn()) =>
  RoiCurrencyToggle({ value, onChange }) as ReactElement;
const button = (value: "USD" | "CAD", which: "usd" | "cad", onChange = vi.fn()) =>
  findByTestId(tree(value, onChange), `roi-currency-${which}`)[0];

describe("the group", () => {
  it("is a group labelled Currency, with the test id roi-currency-toggle", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="USD" onChange={() => {}} />);
    expect(html).toContain('data-testid="roi-currency-toggle"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Currency"');
  });

  it("has two buttons, USD and CAD, in this order", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="USD" onChange={() => {}} />);
    const labels = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(labels).toEqual(["USD", "CAD"]);
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it("both buttons are buttons that submit nothing, with their test ids", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="USD" onChange={() => {}} />);
    expect(html.match(/type="button"/g)).toHaveLength(2);
    expect(html).toContain('data-testid="roi-currency-usd"');
    expect(html).toContain('data-testid="roi-currency-cad"');
  });

  it("is as tall as the controls beside it: 40px (h-10) with one border", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="USD" onChange={() => {}} />);
    expect(html).toMatch(/h-10/);
    expect(html).toMatch(/border/);
  });
});

describe("the pressed button", () => {
  it("USD is pressed, CAD is not, when the value is USD", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="USD" onChange={() => {}} />);
    expect(html).toMatch(
      /aria-pressed="true"[^>]*data-testid="roi-currency-usd"|data-testid="roi-currency-usd"[^>]*aria-pressed="true"/,
    );
    expect(html).toMatch(
      /aria-pressed="false"[^>]*data-testid="roi-currency-cad"|data-testid="roi-currency-cad"[^>]*aria-pressed="false"/,
    );
  });

  it("CAD is pressed, USD is not, when the value is CAD", () => {
    const html = renderToStaticMarkup(<RoiCurrencyToggle value="CAD" onChange={() => {}} />);
    expect(html).toMatch(
      /aria-pressed="true"[^>]*data-testid="roi-currency-cad"|data-testid="roi-currency-cad"[^>]*aria-pressed="true"/,
    );
    expect(html).toMatch(
      /aria-pressed="false"[^>]*data-testid="roi-currency-usd"|data-testid="roi-currency-usd"[^>]*aria-pressed="false"/,
    );
  });

  it("only one button is pressed at a time", () => {
    for (const value of ["USD", "CAD"] as const) {
      const html = renderToStaticMarkup(<RoiCurrencyToggle value={value} onChange={() => {}} />);
      expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
    }
  });

  it("the pressed one looks different from the other", () => {
    const pressed = String(button("USD", "usd").props.className);
    const other = String(button("USD", "cad").props.className);
    expect(pressed).not.toBe(other);
  });
});

describe("a click", () => {
  it("on the button that is not pressed asks for its currency", () => {
    const onChange = vi.fn();
    (button("USD", "cad", onChange).props.onClick as () => void)();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("CAD");

    const back = vi.fn();
    (button("CAD", "usd", back).props.onClick as () => void)();
    expect(back).toHaveBeenCalledWith("USD");
  });

  it("on the pressed button does nothing", () => {
    const onChange = vi.fn();
    (button("USD", "usd", onChange).props.onClick as () => void)();
    (button("CAD", "cad", onChange).props.onClick as () => void)();
    expect(onChange).not.toHaveBeenCalled();
  });
});
