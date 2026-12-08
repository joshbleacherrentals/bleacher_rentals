import { describe, expect, it } from "vitest";
import type { CallView, TextView } from "@/features/allo/logic/communicationView";
import type { ActivityEmail } from "@/features/companiesContacts/logic/emailActivity";
import { mergeTimeline, timelineFilters, toMillis } from "./timeline";

const email = (key: string, date: string | null) => ({ key, date }) as ActivityEmail;
const call = (id: string, occurredAt: string) => ({ id, occurredAt }) as CallView;
const text = (id: string, occurredAt: string) => ({ id, occurredAt }) as TextView;

describe("toMillis", () => {
  it("reads ISO and the database's text form alike", () => {
    const iso = Date.parse("2026-12-07T17:31:45.123Z");
    expect(toMillis("2026-12-07T17:31:45.123Z")).toBe(iso);
    expect(toMillis("2026-12-07 17:31:45.123+00")).toBe(iso);
    expect(toMillis("2026-12-07 17:31:45.123Z")).toBe(iso);
  });

  it.each([null, undefined, "", "not a date"])("gives null for %j", (v) =>
    expect(toMillis(v)).toBeNull(),
  );
});

describe("mergeTimeline", () => {
  it("puts every source in one list, newest first, undated last", () => {
    const items = mergeTimeline({
      emails: [email("e1", "2026-12-05T10:00:00Z"), email("e2", null)],
      calls: [call("c1", "2026-12-07T10:00:00Z")],
      texts: [text("t1", "2026-12-06 10:00:00+00")],
      internal: [
        { id: "m1", author: "Josh", body: "Gate is narrow", createdAt: "2026-12-06T12:00:00Z" },
      ],
    });
    expect(items.map((i) => i.key)).toEqual([
      "call-c1",
      "internal-m1",
      "text-t1",
      "email-e1",
      "email-e2",
    ]);
  });

  it("is empty with nothing to show", () => {
    expect(mergeTimeline({})).toEqual([]);
  });
});

describe("timelineFilters", () => {
  it("offers Internal only where there is a quote's chat", () => {
    expect(timelineFilters(false)).toEqual(["all", "emails", "calls", "texts"]);
    expect(timelineFilters(true)).toEqual(["all", "emails", "calls", "texts", "internal"]);
  });
});
