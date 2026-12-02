import { describe, it, expect } from "vitest";
import {
  buildFirstDateRow,
  buildFirstDateRows,
  buildScheduleRows,
  describeInstallmentForLog,
  formatPercentBps,
  FIRST_INSTALLMENT_DATE_FIELD,
  PAYMENT_SCHEDULE_FIELD,
} from "./scheduleLog";
import { diffSchedule, type ExistingInstallment } from "./scheduleDiff";
import type { PaymentInstallment } from "../types/quoteTypes";

const EVENT = "event-1";
const USER = "user-1";

const before = (
  id: string,
  dueDate: string,
  percentageBps: number,
  dueOnSigning = false,
  currency = "USD",
): ExistingInstallment => ({ id, dueDate, percentageBps, currency, dueOnSigning });
const after = (
  id: string,
  dueDate: string,
  percentageBps: number,
  dueOnSigning = false,
): PaymentInstallment => ({ id, dueDate, percentageBps, dueOnSigning });

function rowsFor(
  existing: ExistingInstallment[],
  next: PaymentInstallment[],
  firstDateEditable = true,
  currency: "USD" | "CAD" = "USD",
) {
  const diff = diffSchedule(existing, next, currency, { firstDateEditable });
  const input = {
    eventId: EVENT,
    changedByUserUuid: USER,
    existing,
    diff,
    firstDateEditable,
  };
  return { schedule: buildScheduleRows(input), first: buildFirstDateRows(input) };
}

describe("formatPercentBps", () => {
  it("writes whole percentages without decimals and fractional ones with up to two", () => {
    expect(formatPercentBps(5000)).toBe("50%");
    expect(formatPercentBps(3333)).toBe("33.33%");
    expect(formatPercentBps(1250)).toBe("12.5%");
    expect(formatPercentBps(10000)).toBe("100%");
    expect(formatPercentBps(0)).toBe("0%");
  });
});

describe("describeInstallmentForLog", () => {
  it("is the due date and the percentage", () => {
    expect(describeInstallmentForLog({ dueDate: "2026-08-31", percentageBps: 5000 })).toBe(
      "Due Aug 31, 2026 · 50%",
    );
  });

  it("says 'on signing' when there is no date", () => {
    expect(describeInstallmentForLog({ dueDate: "", percentageBps: 3333 })).toBe(
      "Due on signing · 33.33%",
    );
  });
});

describe("buildScheduleRows: the rest of the schedule", () => {
  it("writes an added installment with its text in the next value", () => {
    const { schedule } = rowsFor([], [after("n", "2026-09-30", 2500)]);
    expect(schedule).toEqual([
      {
        eventId: EVENT,
        changedByUserUuid: USER,
        fieldName: PAYMENT_SCHEDULE_FIELD,
        prevValue: null,
        nextValue: "Due Sep 30, 2026 · 25%",
        actionType: "schedule_add",
      },
    ]);
  });

  it("writes a removed installment with its text in the previous value", () => {
    const { schedule } = rowsFor([before("r", "2026-09-30", 2500)], []);
    expect(schedule).toEqual([
      {
        eventId: EVENT,
        changedByUserUuid: USER,
        fieldName: PAYMENT_SCHEDULE_FIELD,
        prevValue: "Due Sep 30, 2026 · 25%",
        nextValue: null,
        actionType: "schedule_remove",
      },
    ]);
  });

  it("writes a changed installment with the text before and after, matched by id", () => {
    const { schedule } = rowsFor(
      [before("c", "2026-09-30", 5000)],
      [after("c", "2026-10-15", 3000)],
    );
    expect(schedule).toEqual([
      {
        eventId: EVENT,
        changedByUserUuid: USER,
        fieldName: PAYMENT_SCHEDULE_FIELD,
        prevValue: "Due Sep 30, 2026 · 50%",
        nextValue: "Due Oct 15, 2026 · 30%",
        actionType: "schedule_change",
      },
    ]);
  });

  it("writes one row per changed installment", () => {
    const { schedule } = rowsFor(
      [before("a", "2026-09-30", 5000), before("b", "2026-10-30", 5000)],
      [after("a", "2026-09-30", 3000), after("b", "2026-10-30", 7000)],
    );
    expect(schedule.map((r) => r.actionType)).toEqual(["schedule_change", "schedule_change"]);
  });

  it("writes nothing for a change of only the stored currency", () => {
    const { schedule } = rowsFor(
      [before("c", "2026-09-30", 5000, false, "USD")],
      [after("c", "2026-09-30", 5000)],
      true,
      "CAD",
    );
    expect(schedule).toEqual([]);
  });

  it("writes nothing when nothing changed", () => {
    const { schedule, first } = rowsFor(
      [before("c", "2026-09-30", 5000)],
      [after("c", "2026-09-30", 5000)],
    );
    expect(schedule).toEqual([]);
    expect(first).toEqual([]);
  });

  it("says 'on signing' for an added installment that is the marked one without a date", () => {
    const { schedule } = rowsFor([], [after("m", "", 10000, true)]);
    expect(schedule[0].nextValue).toBe("Due on signing · 100%");
  });
});

describe("the first row: its date and its percentage are two facts", () => {
  const marked = (date: string, bps = 5000) => before("m", date, bps, true);

  it("a change of only the date is the first-date row and no schedule row", () => {
    const { schedule, first } = rowsFor(
      [marked("2026-11-26")],
      [after("m", "2026-12-15", 5000, true)],
    );
    expect(schedule).toEqual([]);
    expect(first).toEqual([
      {
        eventId: EVENT,
        changedByUserUuid: USER,
        fieldName: FIRST_INSTALLMENT_DATE_FIELD,
        prevValue: "Nov 26, 2026",
        nextValue: "Dec 15, 2026",
        actionType: "update",
      },
    ]);
  });

  it("a change of only the percentage is a schedule row and no first-date row", () => {
    const { schedule, first } = rowsFor(
      [marked("2026-11-26")],
      [after("m", "2026-11-26", 3000, true)],
    );
    expect(first).toEqual([]);
    expect(schedule).toEqual([
      {
        eventId: EVENT,
        changedByUserUuid: USER,
        fieldName: PAYMENT_SCHEDULE_FIELD,
        prevValue: "Due Nov 26, 2026 · 50%",
        nextValue: "Due Nov 26, 2026 · 30%",
        actionType: "schedule_change",
      },
    ]);
  });

  it("both changes make both rows", () => {
    const { schedule, first } = rowsFor(
      [marked("2026-11-26")],
      [after("m", "2026-12-15", 3000, true)],
    );
    expect(first).toHaveLength(1);
    expect(schedule).toHaveLength(1);
    expect(schedule[0].actionType).toBe("schedule_change");
  });

  it("the previous value is 'On signing' when the row had no date", () => {
    const { first } = rowsFor([marked("")], [after("m", "2026-12-15", 5000, true)]);
    expect(first[0].prevValue).toBe("On signing");
    expect(first[0].nextValue).toBe("Dec 15, 2026");
  });

  it("writes no first-date row when the caller may not change the date", () => {
    const { first } = rowsFor(
      [marked("2026-11-26")],
      [after("m", "2026-12-15", 3000, true)],
      false,
    );
    expect(first).toEqual([]);
  });

  it("writes no first-date row for an empty date", () => {
    const { first } = rowsFor([marked("2026-11-26")], [after("m", "", 3000, true)]);
    expect(first).toEqual([]);
  });
});

describe("buildFirstDateRow (the first-date button)", () => {
  it("is the same row", () => {
    expect(
      buildFirstDateRow({
        eventId: EVENT,
        changedByUserUuid: USER,
        from: "2026-11-26",
        to: "2026-12-01",
      }),
    ).toEqual({
      eventId: EVENT,
      changedByUserUuid: USER,
      fieldName: FIRST_INSTALLMENT_DATE_FIELD,
      prevValue: "Nov 26, 2026",
      nextValue: "Dec 1, 2026",
      actionType: "update",
    });
  });

  it("says 'On signing' for a row with no date, and keeps an empty author", () => {
    const row = buildFirstDateRow({
      eventId: EVENT,
      changedByUserUuid: null,
      from: null,
      to: "2026-12-01",
    });
    expect(row.prevValue).toBe("On signing");
    expect(row.changedByUserUuid).toBeNull();
  });
});
