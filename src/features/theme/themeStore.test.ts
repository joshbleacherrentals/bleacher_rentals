import { describe, expect, it } from "vitest";
import { resolveScheme, useThemeStore } from "./themeStore";

describe("theme preference", () => {
  it("starts on light, so nobody's app changes until they choose", () => {
    expect(useThemeStore.getState().mode).toBe("light");
  });

  it("follows the computer only on System", () => {
    expect(resolveScheme("system", true)).toBe("dark");
    expect(resolveScheme("system", false)).toBe("light");
    expect(resolveScheme("light", true)).toBe("light");
    expect(resolveScheme("dark", false)).toBe("dark");
  });
});
