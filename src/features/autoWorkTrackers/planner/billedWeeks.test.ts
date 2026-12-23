import { describe, expect, it } from "vitest";
import { withoutBilledWeeks } from "./billedWeeks";

type P = { id: string; driverUuid: string; date: string; previousId: string | null };

const p = (id: string, driverUuid: string, date: string, previousId: string | null = null): P => ({
  id,
  driverUuid,
  date,
  previousId,
});

describe("withoutBilledWeeks", () => {
  it("keeps everything when no week has a bill", () => {
    const planned = [p("a", "d1", "2026-09-22"), p("b", "d2", "2026-09-23")];
    const out = withoutBilledWeeks(planned, new Set());
    expect(out.keep).toEqual(planned);
    expect(out.skipped).toEqual([]);
  });

  it("leaves out a trip in a driver-week that has a bill, for every day of that week", () => {
    const planned = [
      p("a", "d1", "2026-09-22"),
      p("b", "d1", "2026-09-27"),
      p("c", "d1", "2026-09-29"),
      p("d", "d2", "2026-09-22"),
    ];
    const out = withoutBilledWeeks(planned, new Set(["d1|2026-09-21"]));
    expect(out.keep.map((t) => t.id)).toEqual(["c", "d"]);
    expect(out.skipped.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("clears the previous-tracker link that points at a trip left out", () => {
    const planned = [p("a", "d1", "2026-09-22"), p("b", "d1", "2026-09-29", "a")];
    const out = withoutBilledWeeks(planned, new Set(["d1|2026-09-21"]));
    expect(out.keep).toEqual([p("b", "d1", "2026-09-29", null)]);
  });

  it("keeps a previous-tracker link that points at a trip that is kept", () => {
    const planned = [p("a", "d1", "2026-09-29"), p("b", "d1", "2026-09-30", "a")];
    const out = withoutBilledWeeks(planned, new Set(["d1|2026-09-21"]));
    expect(out.keep).toEqual(planned);
  });
});
