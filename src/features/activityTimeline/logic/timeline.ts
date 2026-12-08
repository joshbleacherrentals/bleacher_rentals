import type { CallView, TextView } from "@/features/allo/logic/communicationView";
import type { ActivityEmail } from "@/features/companiesContacts/logic/emailActivity";

// The Activities timeline: everything that has happened with a contact (and, on a quote, the
// quote's internal chat) in one list, newest first. Each source keeps its own shape; this file only
// decides the order and which filters a page offers.

/** An internal chat message as the timeline shows it (read only; the chat itself is the Internal filter). */
export type InternalNote = { id: string; author: string; body: string; createdAt: string };

export type TimelineItem =
  | { kind: "email"; key: string; at: number | null; email: ActivityEmail }
  | { kind: "call"; key: string; at: number | null; call: CallView }
  | { kind: "text"; key: string; at: number | null; text: TextView }
  | { kind: "internal"; key: string; at: number | null; note: InternalNote };

export const TIMELINE_FILTERS = ["all", "emails", "calls", "texts", "internal"] as const;
export type TimelineFilter = (typeof TIMELINE_FILTERS)[number];

export const FILTER_LABELS: Record<TimelineFilter, string> = {
  all: "All",
  emails: "Emails",
  calls: "Calls",
  texts: "Texts",
  internal: "Internal",
};

/** The filters a page offers: Internal only where there is a quote's chat to show. */
export function timelineFilters(withInternal: boolean): TimelineFilter[] {
  return TIMELINE_FILTERS.filter((f) => withInternal || f !== "internal");
}

/**
 * A stored time as milliseconds, or null. Accepts ISO ("2026-12-07T17:31:45Z") and the database's
 * text form ("2026-12-07 17:31:45.123+00"), which Date.parse does not read everywhere.
 */
export function toMillis(value: string | null | undefined): number | null {
  if (!value) return null;
  const iso = value
    .trim()
    .replace(" ", "T")
    .replace(/([+-]\d\d)$/, "$1:00");
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/** Everything in one list, newest first; anything without a usable time goes last. */
export function mergeTimeline(sources: {
  emails?: ActivityEmail[];
  calls?: CallView[];
  texts?: TextView[];
  internal?: InternalNote[];
}): TimelineItem[] {
  const items: TimelineItem[] = [
    ...(sources.emails ?? []).map((email) => ({
      kind: "email" as const,
      key: `email-${email.key}`,
      at: toMillis(email.date),
      email,
    })),
    ...(sources.calls ?? []).map((call) => ({
      kind: "call" as const,
      key: `call-${call.id}`,
      at: toMillis(call.occurredAt),
      call,
    })),
    ...(sources.texts ?? []).map((text) => ({
      kind: "text" as const,
      key: `text-${text.id}`,
      at: toMillis(text.occurredAt),
      text,
    })),
    ...(sources.internal ?? []).map((note) => ({
      kind: "internal" as const,
      key: `internal-${note.id}`,
      at: toMillis(note.createdAt),
      note,
    })),
  ];
  return items.sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity));
}
