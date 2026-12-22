import { describe, expect, it } from "vitest";
import { isLookingAt, LOOKING_MS, noteLooking, stopLooking } from "./looking";

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("isLookingAt", () => {
  it("lasts 30 seconds after the last move or key, for that chat only", () => {
    const store = memoryStore();
    noteLooking("c1", 1_000, store);
    expect(isLookingAt("c1", 1_000 + LOOKING_MS - 1, store)).toBe(true);
    expect(isLookingAt("c1", 1_000 + LOOKING_MS, store)).toBe(false);
    expect(isLookingAt("c2", 1_000, store)).toBe(false);
  });

  it("ends at once on leaving the window or the chat", () => {
    const store = memoryStore();
    noteLooking("c1", 1_000, store);
    stopLooking("c1", store);
    expect(isLookingAt("c1", 1_001, store)).toBe(false);
  });

  it("is never true when the browser has no storage", () => {
    expect(isLookingAt("c1", 0, null)).toBe(false);
  });
});
