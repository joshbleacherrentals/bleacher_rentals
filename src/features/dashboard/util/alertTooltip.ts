import type { AlertTooltipItem } from "../state/useTooltipStore";

/** What the alert badge looks up: the alerts of an event tile, or of a work tracker. */
export type AlertTarget = {
  eventUuid?: string | null;
  bleacherEventUuid?: string | null;
  workTrackerUuid?: string | null;
};

/** One alert as the tooltip needs it. */
export type AlertDetailRow = { title: string | null; message: string | null };

/** How many alerts the tooltip lists; the rest are only counted. */
export const MAX_ALERTS_IN_TOOLTIP = 5;

/**
 * The tooltip of an alert badge: the title and the message of each alert, so the reader sees what
 * is wrong without opening the event. At most `max` alerts are listed and `more` counts the rest.
 * Returns null when there is nothing to show.
 */
export function buildAlertTooltip(
  rows: readonly AlertDetailRow[],
  max: number = MAX_ALERTS_IN_TOOLTIP,
): { items: AlertTooltipItem[]; more: number } | null {
  if (rows.length === 0) return null;

  const items = rows.slice(0, max).map((row) => ({
    title: row.title?.trim() || "Alert",
    message: row.message?.trim() || null,
  }));
  return { items, more: Math.max(0, rows.length - items.length) };
}
