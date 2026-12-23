import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  DummyDriver,
  Kysely,
  SqliteAdapter,
  SqliteIntrospector,
  SqliteQueryCompiler,
} from "kysely";

const testDb = new Kysely<any>({
  dialect: {
    createAdapter: () => new SqliteAdapter(),
    createDriver: () => new DummyDriver(),
    createIntrospector: (db) => new SqliteIntrospector(db),
    createQueryCompiler: () => new SqliteQueryCompiler(),
  },
});

vi.mock("@/components/providers/SystemProvider", () => ({
  get db() {
    return testDb;
  },
}));

import { compileAlertCountsQuery } from "./usePsAlertCounts";
import { compileAlertDetailsQuery } from "./alertDetailsQuery";

const TODAY = "2026-09-21"; // a Monday, so the transportation window closes on Sunday the 27th
const WINDOW_END = "2026-09-27";

let sqlite: DatabaseSync;

type Detail = { id: string; title: string | null; message: string | null };

function details(target: Parameters<typeof compileAlertDetailsQuery>[2]): Detail[] {
  const compiled = compileAlertDetailsQuery(TODAY, WINDOW_END, target);
  if (!compiled) return [];
  return sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any;
}

function counts(): { entity_uuid: string; entity_type: string; cnt: number }[] {
  const compiled = compileAlertCountsQuery(TODAY, WINDOW_END);
  return sqlite.prepare(compiled.sql).all(...(compiled.parameters as any[])) as any;
}

function addEvent(id: string, start: string, end: string) {
  sqlite.prepare("INSERT INTO Events VALUES (?, ?, ?)").run(id, start, end);
}

function addBleacherEvent(id: string, eventId: string) {
  sqlite.prepare("INSERT INTO BleacherEvents VALUES (?, ?)").run(id, eventId);
}

function addAlert(
  id: string,
  entityUuid: string,
  entityType: string,
  title: string,
  message: string | null = null,
) {
  sqlite
    .prepare("INSERT INTO Alerts VALUES (?, ?, ?, ?, ?)")
    .run(id, entityUuid, entityType, title, message);
}

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE Alerts (id TEXT PRIMARY KEY, entity_uuid TEXT, entity_type TEXT, title TEXT, message TEXT);
    CREATE TABLE Events (id TEXT PRIMARY KEY, event_start TEXT, event_end TEXT);
    CREATE TABLE BleacherEvents (id TEXT PRIMARY KEY, event_uuid TEXT);
    CREATE TABLE WorkTrackers (id TEXT PRIMARY KEY, date TEXT);
  `);
});

describe("compileAlertDetailsQuery", () => {
  it("returns the title and the message of an alert on the event", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addAlert("a-1", "ev-1", "event", "Event Requirements Not Met", "Bleacher mismatch: 1 needed");

    expect(details({ eventUuid: "ev-1" })).toEqual([
      { id: "a-1", title: "Event Requirements Not Met", message: "Bleacher mismatch: 1 needed" },
    ]);
  });

  it("returns the alerts of the event and of its place on the bleacher together", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addBleacherEvent("be-1", "ev-1");
    addAlert("a-1", "ev-1", "event", "Event Requirements Not Met", "Needs a venue");
    addAlert("a-2", "be-1", "bleacher_event", "Scheduling Conflict", "Double booked");

    const titles = details({ eventUuid: "ev-1", bleacherEventUuid: "be-1" }).map((d) => d.title);

    expect(titles).toEqual(["Event Requirements Not Met", "Scheduling Conflict"]);
  });

  it("leaves out the alerts of other events and other places on the bleacher", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addEvent("ev-2", "2026-09-24", "2026-09-26");
    addBleacherEvent("be-1", "ev-1");
    addBleacherEvent("be-2", "ev-2");
    addAlert("a-1", "ev-1", "event", "Mine");
    addAlert("a-2", "ev-2", "event", "Not mine");
    addAlert("a-3", "be-2", "bleacher_event", "Not mine either");

    expect(details({ eventUuid: "ev-1", bleacherEventUuid: "be-1" }).map((d) => d.id)).toEqual([
      "a-1",
    ]);
  });

  it("does not mix up an event id with an alert of another entity type", () => {
    addEvent("same-id", "2026-09-24", "2026-09-26");
    addAlert("a-1", "same-id", "work_tracker", "Work Tracker Pending Acceptance");

    expect(details({ eventUuid: "same-id" })).toEqual([]);
  });

  it("returns the alerts of a work tracker", () => {
    sqlite.prepare("INSERT INTO WorkTrackers VALUES (?, ?)").run("wt-1", "2026-09-22");
    addAlert(
      "a-1",
      "wt-1",
      "work_tracker",
      "Work Tracker Pending Acceptance",
      "Driver has not accepted",
    );

    expect(details({ workTrackerUuid: "wt-1" })).toEqual([
      {
        id: "a-1",
        title: "Work Tracker Pending Acceptance",
        message: "Driver has not accepted",
      },
    ]);
  });

  it("is not built when there is nothing to look up", () => {
    expect(compileAlertDetailsQuery(TODAY, WINDOW_END, {})).toBeNull();
    expect(
      compileAlertDetailsQuery(TODAY, WINDOW_END, {
        eventUuid: null,
        bleacherEventUuid: undefined,
      }),
    ).toBeNull();
  });

  it("hides what the badge does not count: No Transportation after the window", () => {
    addEvent("ev-october", "2026-10-09", "2026-10-13");
    addBleacherEvent("be-october", "ev-october");
    addAlert("a-1", "be-october", "bleacher_event", "No Transportation", "Far away");

    expect(details({ eventUuid: "ev-october", bleacherEventUuid: "be-october" })).toEqual([]);
  });

  it("hides what the badge does not count: an event that has ended", () => {
    addEvent("ev-past", "2026-09-01", "2026-09-20");
    addAlert("a-1", "ev-past", "event", "Event Requirements Not Met");

    expect(details({ eventUuid: "ev-past" })).toEqual([]);
  });

  it("shows a No Transportation alert inside the window", () => {
    addEvent("ev-soon", "2026-09-24", "2026-09-26");
    addBleacherEvent("be-soon", "ev-soon");
    addAlert("a-1", "be-soon", "bleacher_event", "No Transportation", "Last known location: X");

    expect(details({ bleacherEventUuid: "be-soon" })).toHaveLength(1);
  });

  it("keeps a message that is missing as null", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addAlert("a-1", "ev-1", "event", "Event Requirements Not Met", null);

    expect(details({ eventUuid: "ev-1" })[0].message).toBeNull();
  });

  it("lists the alerts in a steady order, by title and then by id", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addAlert("a-3", "ev-1", "event", "B title");
    addAlert("a-2", "ev-1", "event", "A title");
    addAlert("a-1", "ev-1", "event", "B title");

    expect(details({ eventUuid: "ev-1" }).map((d) => d.id)).toEqual(["a-2", "a-1", "a-3"]);
  });

  it("shows exactly as many alerts as the badge counts", () => {
    addEvent("ev-1", "2026-09-24", "2026-09-26");
    addBleacherEvent("be-1", "ev-1");
    addAlert("a-1", "ev-1", "event", "One");
    addAlert("a-2", "ev-1", "event", "Two");
    addAlert("a-3", "be-1", "bleacher_event", "Three");
    addAlert("a-4", "be-1", "bleacher_event", "No Transportation");
    addEvent("ev-late", "2026-10-20", "2026-10-22");
    addBleacherEvent("be-late", "ev-late");
    addAlert("a-5", "be-late", "bleacher_event", "No Transportation");

    const badge = counts()
      .filter((c) => c.entity_uuid === "ev-1" || c.entity_uuid === "be-1")
      .reduce((sum, c) => sum + c.cnt, 0);

    expect(details({ eventUuid: "ev-1", bleacherEventUuid: "be-1" })).toHaveLength(badge);
  });
});
