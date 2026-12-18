import { expect } from "vitest";

/**
 * The new chat rows in the shape the old event-chat SQL returned, for the differential tests:
 * every conversation is an event's, and its id is the event's id.
 */
export function asOldRows(
  rows: {
    conversationUuid: string;
    kind: string;
    title: string | null;
    latestMessageAt: string | null;
  }[],
) {
  return rows.map((r) => {
    expect(r.kind).toBe("event");
    return {
      eventUuid: r.conversationUuid,
      eventName: r.title,
      latestMessageAt: r.latestMessageAt,
    };
  });
}
