import { describe, it, expect } from "vitest";
import { depositOverdueLabel } from "./depositOverdueLabel";

describe("depositOverdueLabel", () => {
  it("writes the days in plural", () => {
    expect(depositOverdueLabel(5)).toBe("Deposit overdue — 5 days");
  });

  it("writes one day in singular", () => {
    expect(depositOverdueLabel(1)).toBe("Deposit overdue — 1 day");
  });

  it("writes 0 days on the day the deposit falls due", () => {
    expect(depositOverdueLabel(0)).toBe("Deposit overdue — 0 days");
  });
});
