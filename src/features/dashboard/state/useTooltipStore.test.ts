import { describe, it, expect } from "vitest";
import { isIconTooltip, type TooltipContent } from "./useTooltipStore";

describe("isIconTooltip", () => {
  it("is true for the tooltip of the deposit coin", () => {
    const content: TooltipContent = { kind: "text", text: "Deposit overdue — 3 days" };
    expect(isIconTooltip(content)).toBe(true);
  });

  it("is true for the tooltip of the alert badge", () => {
    const content: TooltipContent = {
      kind: "alerts",
      items: [{ title: "A", message: null }],
      more: 0,
    };
    expect(isIconTooltip(content)).toBe(true);
  });

  it("is false for the address and the distance of the cell under the pointer", () => {
    expect(isIconTooltip({ kind: "address", text: "1 Main St" })).toBe(false);
    expect(isIconTooltip({ kind: "distance", origin: "A", dest: "B" })).toBe(false);
  });

  it("is false when there is no tooltip", () => {
    expect(isIconTooltip(null)).toBe(false);
  });
});
