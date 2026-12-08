import type { TablesInsert } from "../../../../database.types";

// Turns an Allô conversation item (a call or a text, as the API and the webhook send it) into
// the rows we store. Allô's own values are kept as sent; the whole item goes into `raw`.

export type AlloCommunicationRow = TablesInsert<"AlloCommunications">;
export type AlloAttachmentRow = Omit<
  TablesInsert<"AlloCommunicationAttachments">,
  "allo_communication_uuid"
>;

/** The fields of an Allô item we read. Anything else is kept only in `raw`. */
export type AlloItem = {
  id?: unknown;
  type?: unknown;
  direction?: unknown;
  allo_number?: unknown;
  contact_number?: unknown;
  date?: unknown;
  user?: { id?: unknown; name?: unknown; email?: unknown } | null;
  // Calls
  result?: unknown;
  duration?: unknown;
  recording_duration?: unknown;
  summary?: unknown;
  transcript?: unknown;
  // Texts
  content?: unknown;
  status?: unknown;
  message_type?: unknown;
  attachments?: unknown;
};

export const STORED_KINDS = ["CALL", "SMS"] as const;

const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const whole = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null;

/** True for the items we store: calls and texts. Faxes and anything new are skipped. */
export function isStoredKind(item: AlloItem): boolean {
  return STORED_KINDS.some((k) => k === item.type);
}

/**
 * The row for one Allô item, with its attachments, or null when it is not a call or a text or
 * lacks what every row needs (id, direction, date, both numbers). `now` is the updated_at.
 */
export function toCommunicationRow(
  item: AlloItem,
  now: string,
): { row: AlloCommunicationRow; attachments: AlloAttachmentRow[] } | null {
  if (!isStoredKind(item)) return null;
  const alloId = text(item.id);
  const direction = text(item.direction);
  const occurredAt = text(item.date);
  const alloLine = text(item.allo_number);
  const counterparty = text(item.contact_number);
  if (!alloId || !direction || !occurredAt || !alloLine || !counterparty) return null;

  const isCall = item.type === "CALL";
  const row: AlloCommunicationRow = {
    allo_id: alloId,
    kind: item.type as string,
    direction,
    occurred_at: occurredAt,
    allo_line_e164: alloLine,
    counterparty_e164: counterparty,
    handled_by_allo_user_id: text(item.user?.id),
    handled_by_name: text(item.user?.name),
    handled_by_email: text(item.user?.email),
    call_result: isCall ? text(item.result) : null,
    duration_seconds: isCall ? whole(item.duration) : null,
    recording_duration_seconds: isCall ? whole(item.recording_duration) : null,
    summary: isCall ? text(item.summary) : null,
    transcript: isCall && Array.isArray(item.transcript) ? item.transcript : null,
    // The SMS body can be empty (a picture-only MMS): keep "" rather than null.
    content: isCall ? null : typeof item.content === "string" ? item.content : null,
    sms_status: isCall ? null : text(item.status),
    message_type: isCall ? null : text(item.message_type),
    raw: item as AlloCommunicationRow["raw"],
    updated_at: now,
  };

  const attachments: AlloAttachmentRow[] = [];
  if (!isCall && Array.isArray(item.attachments)) {
    for (const a of item.attachments as Record<string, unknown>[]) {
      const fileName = text(a?.file_name);
      if (!fileName) continue;
      attachments.push({
        file_name: fileName,
        content_type: text(a.content_type),
        file_size_bytes: whole(a.file_size),
      });
    }
  }
  return { row, attachments };
}
