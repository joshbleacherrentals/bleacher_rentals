import { describe, expect, it } from "vitest";
import { feedDay, placeMessages } from "./messageFeed";

/** Local times, as the feed's days are the reader's own. */
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const message = (id: string, user_uuid: string, created_at: string, is_system = false) => ({
  id,
  user_uuid,
  created_at,
  is_system,
});

describe("placeMessages", () => {
  const place = (messages: ReturnType<typeof message>[], dividerId: string | null = null) =>
    placeMessages(messages, dividerId).map(
      (p) =>
        `${p.newDay ? "day " : ""}${p.continued ? "continued" : "named"}${p.endsGroup ? " end" : ""}`,
    );

  it("names a person once for messages close together", () => {
    const messages = [
      message("1", "ann", at(21, 10)),
      message("2", "ann", at(21, 10, 1)),
      message("3", "sam", at(21, 10, 2)),
      message("4", "sam", at(21, 10, 30)),
    ];
    expect(place(messages)).toEqual(["day named", "continued end", "named end", "named end"]);
  });

  it("starts again after a day, a system message and the new messages line", () => {
    expect(place([message("1", "ann", at(21, 23, 59)), message("2", "ann", at(22, 0, 1))])).toEqual(
      ["day named end", "day named end"],
    );
    expect(
      place([
        message("1", "ann", at(21, 10)),
        message("2", "ann", at(21, 10, 1), true),
        message("3", "ann", at(21, 10, 2)),
      ]),
    ).toEqual(["day named end", "named end", "named end"]);
    expect(
      place([message("1", "ann", at(21, 10)), message("2", "ann", at(21, 10, 1))], "2"),
    ).toEqual(["day named end", "named end"]);
  });

  it("is empty for an empty chat", () => expect(placeMessages([], null)).toEqual([]));
});

describe("feedDay", () => {
  const now = new Date(2027, 0, 1, 9);
  it("says today and yesterday, over a new year too", () => {
    expect(feedDay(new Date(2027, 0, 1, 0, 1).toISOString(), now)).toBe("Today");
    expect(feedDay(at(31, 23, 59), now)).toBe("Yesterday");
  });
  it("adds the year only when it is another one", () => {
    expect(feedDay(at(30, 12), now)).toContain("2026");
    expect(feedDay(at(20, 12), new Date(2026, 11, 31))).not.toContain("2026");
  });
});
