import { beforeEach, describe, expect, it } from "vitest";
import { EventsUtil } from "./Events";
import { useAlertCountsStore } from "../state/useAlertCountsStore";
import { useDepositOverdueStore } from "../state/useDepositOverdueStore";
import type { Bleacher, BleacherEvent } from "../types";

const DATES = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"];

function persistedEvent(overrides: Partial<BleacherEvent> = {}): BleacherEvent {
  return {
    eventUuid: "event-1",
    bleacherEventUuid: "be-1",
    eventName: "TX - Wimberley - New Year's Eve Event",
    address: "101 Wimberley Square",
    eventStart: "2026-12-31",
    eventEnd: "2026-12-31",
    hslHue: 280,
    booked: true,
    goodshuffleUrl: null,
    ...overrides,
  };
}

function bleacher(events: BleacherEvent[]): Bleacher {
  return {
    bleacherUuid: "bleacher-454",
    bleacherNumber: 454,
    bleacherRows: 4,
    bleacherSeats: 20,
    summerHomeBase: null,
    winterHomeBase: null,
    bleacherEvents: events,
    blocks: [],
    workTrackers: [],
    maintenanceEvents: [],
    subrentalEvents: [],
    damageReports: [],
    linxupDeviceId: null,
    summerAccountManagerUuid: null,
    winterAccountManagerUuid: null,
    zoneUuid: null,
    zoneName: null,
    storageLocationName: null,
    isAccessible: true,
  };
}

function selectedFor(eventUuid: string | null) {
  return {
    eventUuid,
    bleacherUuids: ["bleacher-454"],
    eventStart: "2026-12-31",
    eventEnd: "2026-12-31",
    eventName: "TX - Wimberley - New Year's Eve Event",
    hslHue: 280,
    selectedStatus: "booked",
  };
}

function spansOf(b: Bleacher, selected?: ReturnType<typeof selectedFor>) {
  const { spansByRow } = EventsUtil.calculateEventSpans([b], DATES, selected ? { selected } : {});
  return spansByRow[0];
}

beforeEach(() => {
  useAlertCountsStore.setState({
    byEventUuid: new Map(),
    byBleacherEventUuid: new Map(),
    byWorkTrackerUuid: new Map(),
  });
  useDepositOverdueStore.setState({ byEventUuid: new Map() });
});

describe("badges on a saved event", () => {
  it("carries the alert count and the overdue deposit days", () => {
    useAlertCountsStore.setState({
      byEventUuid: new Map([["event-1", 1]]),
      byBleacherEventUuid: new Map([["be-1", 2]]),
    });
    useDepositOverdueStore.setState({ byEventUuid: new Map([["event-1", 5]]) });

    const [span] = spansOf(bleacher([persistedEvent()]));

    expect(span.ev.alertCount).toBe(3);
    expect(span.ev.depositOverdueDays).toBe(5);
  });

  it("has neither field when the event has no alert and no overdue deposit", () => {
    const [span] = spansOf(bleacher([persistedEvent()]));

    expect(span.ev).not.toHaveProperty("alertCount");
    expect(span.ev).not.toHaveProperty("depositOverdueDays");
  });

  it("keeps the coin of one event off another event", () => {
    useDepositOverdueStore.setState({ byEventUuid: new Map([["event-2", 9]]) });

    const [span] = spansOf(bleacher([persistedEvent()]));

    expect(span.ev).not.toHaveProperty("depositOverdueDays");
  });
});

describe("badges on the selected event (the one open in the event form)", () => {
  it("is the only span of the event while it is open, and it is marked as selected", () => {
    const spans = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    expect(spans).toHaveLength(1);
    expect(spans[0].ev.isSelected).toBe(true);
  });

  it("keeps the overdue deposit coin of the event it previews", () => {
    useDepositOverdueStore.setState({ byEventUuid: new Map([["event-1", 5]]) });

    const [span] = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    expect(span.ev.isSelected).toBe(true);
    expect(span.ev.depositOverdueDays).toBe(5);
  });

  it("keeps the alert badge of the event it previews, with the bleacher's own alerts too", () => {
    useAlertCountsStore.setState({
      byEventUuid: new Map([["event-1", 1]]),
      byBleacherEventUuid: new Map([["be-1", 2]]),
    });

    const [span] = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    expect(span.ev.alertCount).toBe(3);
  });

  it("has no badges when the event has none", () => {
    const [span] = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    expect(span.ev).not.toHaveProperty("alertCount");
    expect(span.ev).not.toHaveProperty("depositOverdueDays");
  });

  it("is not given another event's deposit", () => {
    useDepositOverdueStore.setState({ byEventUuid: new Map([["event-2", 9]]) });

    const [span] = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    expect(span.ev).not.toHaveProperty("depositOverdueDays");
  });

  it("gives a new, unsaved event no badges", () => {
    useDepositOverdueStore.setState({ byEventUuid: new Map([["-1", 9]]) });
    useAlertCountsStore.setState({ byEventUuid: new Map([["-1", 4]]) });

    const [span] = spansOf(bleacher([]), selectedFor(null));

    expect(span.ev.eventUuid).toBe("-1");
    expect(span.ev).not.toHaveProperty("alertCount");
    expect(span.ev).not.toHaveProperty("depositOverdueDays");
  });

  it("previews an event on a bleacher it was newly added to, still with its deposit coin", () => {
    // The event is saved on another bleacher; this one has no persisted span of it yet.
    useDepositOverdueStore.setState({ byEventUuid: new Map([["event-1", 5]]) });

    const [span] = spansOf(bleacher([]), selectedFor("event-1"));

    expect(span.ev.isSelected).toBe(true);
    expect(span.ev.depositOverdueDays).toBe(5);
  });
});

describe("which alerts the badge of the selected event looks up", () => {
  it("are the alerts of the event and of its saved place on the bleacher", () => {
    const [span] = spansOf(bleacher([persistedEvent()]), selectedFor("event-1"));

    // The preview itself has no place of its own ("-1"); the badge counts the saved one.
    expect(span.ev.bleacherEventUuid).toBe("-1");
    expect(span.ev.alertBleacherEventUuid).toBe("be-1");
  });

  it("are only those of the event when it has no saved place on this bleacher yet", () => {
    const [span] = spansOf(bleacher([]), selectedFor("event-1"));

    expect(span.ev.alertBleacherEventUuid).toBeUndefined();
  });

  it("are none for a new, unsaved event", () => {
    const [span] = spansOf(bleacher([]), selectedFor(null));

    expect(span.ev.alertBleacherEventUuid).toBeUndefined();
  });
});
