import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// The pencil next to the first installment's date on the Billing tab. What it draws, and what a
// click on a day of its calendar does (saveFirstInstallmentDay). The calendar is in
// TaskDatePicker.test.tsx; the write and its Log row are in changeFirstInstallmentDate.test.ts.

const mocks = vi.hoisted(() => ({
  timezone: "America/Toronto",
  change: vi.fn(),
  errorToast: vi.fn(),
}));

vi.mock("@/lib/useTimezoneStore", () => ({
  useTimezoneStore: (select: (s: { timezone: string }) => unknown) =>
    select({ timezone: mocks.timezone }),
}));
vi.mock("../../db/changeFirstInstallmentDate", () => ({
  changeFirstInstallmentDate: (...args: unknown[]) => mocks.change(...args),
}));
vi.mock("@/components/toasts/ErrorToast", () => ({
  createErrorToastNoThrow: (...args: unknown[]) => mocks.errorToast(...args),
}));

import { FirstInstallmentDateButton, saveFirstInstallmentDay } from "./FirstInstallmentDateButton";

const params = {
  eventId: "ev-1",
  installmentId: "inst-1",
  from: "2026-11-26" as string | null,
  day: "2026-12-01",
  userId: "user-1",
};

beforeEach(() => {
  mocks.change.mockReset();
  mocks.errorToast.mockReset();
});

describe("FirstInstallmentDateButton", () => {
  it("is a small button with an accessible name, whether or not the row has a date", () => {
    for (const dueDate of ["2026-11-26", ""]) {
      const html = renderToStaticMarkup(
        <FirstInstallmentDateButton
          eventId="ev-1"
          installmentId="inst-1"
          dueDate={dueDate}
          userId="user-1"
        />,
      );
      expect(html).toMatch(/<button[^>]*aria-label="Change the date of the first installment"/);
    }
  });
});

describe("saveFirstInstallmentDay", () => {
  it("writes the day with the author, and lets the popover close", async () => {
    mocks.change.mockResolvedValue(true);
    expect(await saveFirstInstallmentDay(params)).toBe(true);
    expect(mocks.change).toHaveBeenCalledWith({
      eventId: "ev-1",
      installmentId: "inst-1",
      from: "2026-11-26",
      day: "2026-12-01",
      changedByUserUuid: "user-1",
    });
    expect(mocks.errorToast).not.toHaveBeenCalled();
  });

  it("is not an error to pick the day the row already has", async () => {
    mocks.change.mockResolvedValue(false);
    expect(await saveFirstInstallmentDay({ ...params, day: "2026-11-26" })).toBe(true);
    expect(mocks.errorToast).not.toHaveBeenCalled();
  });

  it("shows only an error toast when the save fails, and keeps the popover open", async () => {
    mocks.change.mockRejectedValue(new Error("Only an admin or an accountant can set the date"));
    expect(await saveFirstInstallmentDay(params)).toBe(false);
    expect(mocks.errorToast).toHaveBeenCalledWith([
      "Only an admin or an accountant can set the date",
    ]);
  });

  it("falls back to a plain sentence for an error with no message", async () => {
    mocks.change.mockRejectedValue(new Error(""));
    await saveFirstInstallmentDay(params);
    expect(mocks.errorToast).toHaveBeenCalledWith([
      "Could not change the date of the first installment.",
    ]);
  });
});
