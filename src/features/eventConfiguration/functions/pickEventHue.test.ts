import { beforeEach, describe, expect, it, vi } from "vitest";

// An event with no saved `hsl_hue` is drawn solid grey on the dashboard once it is booked
// (EventBody's 0x808080 fallback). These tests pin the hue every new event is now given.

const rows: { event_start: string | null; event_end: string | null; hsl_hue: number | null }[] = [];

vi.mock("@/components/providers/SystemProvider", async () => {
  const { DummyDriver, Kysely, SqliteAdapter, SqliteIntrospector, SqliteQueryCompiler } =
    await import("kysely");
  return {
    db: new Kysely<any>({
      dialect: {
        createAdapter: () => new SqliteAdapter(),
        createDriver: () => new DummyDriver(),
        createIntrospector: (db) => new SqliteIntrospector(db),
        createQueryCompiler: () => new SqliteQueryCompiler(),
      },
    }),
  };
});

vi.mock("@/lib/powersync/typedQuery", () => ({
  expect: <T>() => undefined as unknown as T,
  typedGetAll: () => Promise.resolve(rows),
}));

import { fallbackHue, isAllowedHue, pickHueForNewEvent } from "./pickEventHue";

beforeEach(() => {
  rows.length = 0;
});

describe("pickHueForNewEvent", () => {
  it("gives an event with dates a hue away from its neighbours' and outside 40–70", async () => {
    rows.push(
      { event_start: "2026-09-10", event_end: "2026-09-14", hsl_hue: 200 },
      { event_start: "2026-09-01", event_end: "2026-09-03", hsl_hue: 300 },
    );

    const hue = await pickHueForNewEvent({ eventStart: "2026-09-12", eventEnd: "2026-09-13" });

    expect(isAllowedHue(hue)).toBe(true);
    expect(hue).not.toBe(200);
    expect(hue).not.toBe(300);
  });

  it("still gives a hue to an event with no dates, so it is never left without one", async () => {
    const hue = await pickHueForNewEvent({ eventStart: "", eventEnd: "" });

    expect(Number.isInteger(hue)).toBe(true);
    expect(isAllowedHue(hue)).toBe(true);
  });
});

describe("fallbackHue", () => {
  it("never lands in 40–70, from the bottom to the top of the random range", () => {
    for (const r of [0, 0.1, 0.11, 0.2, 0.5, 0.999999]) {
      const hue = fallbackHue(() => r);
      expect(isAllowedHue(hue)).toBe(true);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
    }
  });
});
