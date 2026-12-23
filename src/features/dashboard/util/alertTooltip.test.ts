import { describe, it, expect } from "vitest";
import { buildAlertTooltip, MAX_ALERTS_IN_TOOLTIP } from "./alertTooltip";

describe("buildAlertTooltip", () => {
  it("is nothing when there are no alerts", () => {
    expect(buildAlertTooltip([])).toBeNull();
  });

  it("gives the title and the message of every alert", () => {
    expect(
      buildAlertTooltip([
        { title: "No Transportation", message: "Last known location: Toronto." },
        { title: "Scheduling Conflict", message: "Double booked." },
      ]),
    ).toEqual({
      items: [
        { title: "No Transportation", message: "Last known location: Toronto." },
        { title: "Scheduling Conflict", message: "Double booked." },
      ],
      more: 0,
    });
  });

  it("names an alert with no title simply an alert", () => {
    expect(buildAlertTooltip([{ title: null, message: "Something is off." }])?.items[0].title).toBe(
      "Alert",
    );
    expect(buildAlertTooltip([{ title: "  ", message: "x" }])?.items[0].title).toBe("Alert");
  });

  it("trims the text and drops an empty message", () => {
    expect(buildAlertTooltip([{ title: "  Title  ", message: "  text  " }])?.items).toEqual([
      { title: "Title", message: "text" },
    ]);
    expect(buildAlertTooltip([{ title: "T", message: "   " }])?.items[0].message).toBeNull();
    expect(buildAlertTooltip([{ title: "T", message: null }])?.items[0].message).toBeNull();
  });

  it("shows at most five alerts and counts the rest", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ title: `Alert ${i + 1}`, message: null }));

    const tooltip = buildAlertTooltip(rows);

    expect(MAX_ALERTS_IN_TOOLTIP).toBe(5);
    expect(tooltip?.items.map((i) => i.title)).toEqual([
      "Alert 1",
      "Alert 2",
      "Alert 3",
      "Alert 4",
      "Alert 5",
    ]);
    expect(tooltip?.more).toBe(3);
  });

  it("shows all of them when there are exactly five", () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ title: `Alert ${i + 1}`, message: null }));

    expect(buildAlertTooltip(rows)?.more).toBe(0);
    expect(buildAlertTooltip(rows)?.items).toHaveLength(5);
  });

  it("takes another limit when it is given one", () => {
    const rows = [
      { title: "A", message: null },
      { title: "B", message: null },
      { title: "C", message: null },
    ];

    expect(buildAlertTooltip(rows, 2)).toEqual({
      items: [
        { title: "A", message: null },
        { title: "B", message: null },
      ],
      more: 1,
    });
  });
});
