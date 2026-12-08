import { describe, expect, it } from "vitest";
import { restOfScreenHeight } from "./useFillRestOfScreen";

describe("restOfScreenHeight", () => {
  it("reaches from the element's top to the bottom of the window, less the gap", () => {
    expect(restOfScreenHeight(900, 200, 32, 240)).toBe(668);
  });

  it("never goes below the minimum on a short window", () => {
    expect(restOfScreenHeight(500, 400, 32, 240)).toBe(240);
  });
});
