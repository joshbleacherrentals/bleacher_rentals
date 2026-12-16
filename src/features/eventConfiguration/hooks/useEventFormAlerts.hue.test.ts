import { beforeEach, describe, expect, it, vi } from "vitest";

// The form used to pick a hue for an event that had none and only show it, so the dashboard kept
// drawing the booked event solid grey. It now saves the hue it picks.

vi.mock("@/features/dashboard/db/hooks/powersync/usePsEvents", () => ({}));
vi.mock("@/features/dashboard/db/hooks/powersync/usePsBleacherEvents", () => ({}));
vi.mock("@/features/dashboard/db/hooks/powersync/usePsBleachers", () => ({}));
vi.mock("@/features/alerts/registry", () => ({ alertDefinitions: [] }));
vi.mock("../functions/saveEventPanelChange", () => ({
  setEventHue: vi.fn(() => Promise.resolve()),
}));

import { assignMissingHue } from "./useEventFormAlerts";
import { useCurrentEventStore } from "../state/useCurrentEventStore";
import { setEventHue } from "../functions/saveEventPanelChange";

const neighbours = [{ event_start: "2026-09-10", event_end: "2026-09-14", hsl_hue: 200 }];
const dates = { eventStart: "2026-09-12", eventEnd: "2026-09-13" };

beforeEach(() => {
  vi.mocked(setEventHue).mockClear();
  useCurrentEventStore.getState().setField("hslHue", null);
});

describe("assignMissingHue", () => {
  it("shows and saves a hue for a saved event that has none", () => {
    assignMissingHue({ ...dates, eventUuid: "event-1", hslHue: null }, neighbours, true);

    const hue = useCurrentEventStore.getState().hslHue;
    expect(hue).not.toBeNull();
    expect(hue).not.toBe(200);
    expect(setEventHue).toHaveBeenCalledWith({ eventUuid: "event-1", hslHue: hue });
  });

  it("does not touch an event that already has a hue", () => {
    assignMissingHue({ ...dates, eventUuid: "event-1", hslHue: 120 }, neighbours, true);

    expect(setEventHue).not.toHaveBeenCalled();
    expect(useCurrentEventStore.getState().hslHue).toBeNull();
  });

  it("only shows the hue for an event not saved yet: it has no row to write to", () => {
    assignMissingHue({ ...dates, eventUuid: null, hslHue: null }, neighbours, true);

    expect(useCurrentEventStore.getState().hslHue).not.toBeNull();
    expect(setEventHue).not.toHaveBeenCalled();
  });

  it("waits for dates before picking anything", () => {
    assignMissingHue(
      { eventStart: "", eventEnd: "", eventUuid: "event-1", hslHue: null },
      [],
      true,
    );

    expect(useCurrentEventStore.getState().hslHue).toBeNull();
    expect(setEventHue).not.toHaveBeenCalled();
  });

  it("only shows the hue to someone who may not edit the event: their update would be refused", () => {
    assignMissingHue({ ...dates, eventUuid: "event-1", hslHue: null }, neighbours, false);

    expect(useCurrentEventStore.getState().hslHue).not.toBeNull();
    expect(setEventHue).not.toHaveBeenCalled();
  });
});
