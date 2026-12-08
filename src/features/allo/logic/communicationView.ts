// What the Calls and Texts tabs show, worked out from stored AlloCommunications rows. Everything
// about wording (labels, durations, which results count as missed) lives here, so the components
// only lay it out.

/** An AlloCommunications row as the tabs read it from PowerSync (jsonb arrives as JSON text). */
export type CommunicationRow = {
  id: string;
  allo_id: string | null;
  kind: string | null;
  direction: string | null;
  occurred_at: string | null;
  allo_line_e164: string | null;
  handled_by_name: string | null;
  call_result: string | null;
  duration_seconds: number | null;
  recording_duration_seconds: number | null;
  summary: string | null;
  transcript: string | null;
  content: string | null;
  sms_status: string | null;
  message_type: string | null;
};

export type AttachmentRow = {
  allo_communication_uuid: string | null;
  file_name: string | null;
  content_type: string | null;
  file_size_bytes: number | null;
};

export type Direction = "inbound" | "outbound";
/** How a call result is coloured: good (talked), missed, neutral (voicemail, transfer), bad. */
export type ResultTone = "good" | "missed" | "neutral" | "bad";

export type TranscriptLine = { speaker: "us" | "them"; time: string | null; text: string };

export type CallView = {
  id: string;
  alloId: string;
  direction: Direction;
  occurredAt: string;
  resultLabel: string;
  resultTone: ResultTone;
  durationText: string | null;
  handledBy: string | null;
  ourLine: string | null;
  summary: string | null;
  transcript: TranscriptLine[];
  hasRecording: boolean;
};

export type AttachmentView = {
  fileName: string;
  contentType: string | null;
  isImage: boolean;
  sizeText: string | null;
};

export type TextView = {
  id: string;
  alloId: string;
  direction: Direction;
  occurredAt: string;
  body: string;
  /** Shown only when something is off (not delivered). */
  problem: string | null;
  handledBy: string | null;
  attachments: AttachmentView[];
};

const CALL_RESULTS: Record<string, { label: string; tone: ResultTone }> = {
  ANSWERED: { label: "Answered", tone: "good" },
  VOICEMAIL: { label: "Voicemail", tone: "neutral" },
  RECEIVED: { label: "Missed", tone: "missed" },
  CLOSED: { label: "Missed (hung up while ringing)", tone: "missed" },
  BLOCKED: { label: "Blocked", tone: "bad" },
  FAILED: { label: "Failed", tone: "bad" },
  FAILED_EXTERNAL: { label: "Failed", tone: "bad" },
  TRANSFERRED_AI: { label: "Sent to the AI receptionist", tone: "neutral" },
  TRANSFERRED_EXTERNAL: { label: "Transferred", tone: "neutral" },
};

/** "SOME_VALUE" → "Some value", for a value Allô adds that we have no wording for yet. */
function humanize(value: string): string {
  const words = value.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function callResult(result: string | null): { label: string; tone: ResultTone } {
  if (!result) return { label: "Unknown", tone: "neutral" };
  return CALL_RESULTS[result] ?? { label: humanize(result), tone: "neutral" };
}

/** 313 → "5:13", 3725 → "1:02:05"; null for no duration. */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** +19054993654 → "905-499-3654"; anything else as stored. */
export function formatLine(e164: string | null): string | null {
  if (!e164) return null;
  const nanp = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return nanp ? `${nanp[1]}-${nanp[2]}-${nanp[3]}` : e164;
}

/** 556500 → "543 KB". */
export function formatFileSize(bytes: number | null): string | null {
  if (bytes === null || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The stored transcript JSON as lines; [] when there is none or it does not parse. */
export function parseTranscript(json: string | null): TranscriptLine[] {
  if (!json) return [];
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((line: { source?: unknown; time?: unknown; text?: unknown }) =>
    typeof line?.text === "string" && line.text.trim() !== ""
      ? [
          {
            speaker: line.source === "USER" ? ("us" as const) : ("them" as const),
            time: typeof line.time === "string" ? line.time : null,
            text: line.text,
          },
        ]
      : [],
  );
}

const direction = (value: string | null): Direction =>
  value === "OUTBOUND" ? "outbound" : "inbound";

export function toCallView(row: CommunicationRow): CallView {
  const { label, tone } = callResult(row.call_result);
  return {
    id: row.id,
    alloId: row.allo_id ?? "",
    direction: direction(row.direction),
    occurredAt: row.occurred_at ?? "",
    resultLabel: label,
    resultTone: tone,
    durationText: formatDuration(row.duration_seconds),
    handledBy: row.handled_by_name,
    ourLine: formatLine(row.allo_line_e164),
    summary: row.summary?.trim() || null,
    transcript: parseTranscript(row.transcript),
    hasRecording: (row.recording_duration_seconds ?? 0) > 0,
  };
}

export function toTextView(row: CommunicationRow, attachments: AttachmentRow[]): TextView {
  const status = row.sms_status;
  return {
    id: row.id,
    alloId: row.allo_id ?? "",
    direction: direction(row.direction),
    occurredAt: row.occurred_at ?? "",
    body: row.content ?? "",
    problem: status && status !== "DELIVERED" && status !== "RECEIVED" ? humanize(status) : null,
    handledBy: row.handled_by_name,
    attachments: attachments.flatMap((a) =>
      a.file_name
        ? [
            {
              fileName: a.file_name,
              contentType: a.content_type,
              isImage: (a.content_type ?? "").startsWith("image/"),
              sizeText: formatFileSize(a.file_size_bytes),
            },
          ]
        : [],
    ),
  };
}

/**
 * Items grouped by calendar day in `timeZone` (the app counts days in Toronto), keeping their
 * order. Each group's key is the day as YYYY-MM-DD.
 */
export function groupByDay<T extends { occurredAt: string }>(
  items: T[],
  timeZone = "America/Toronto",
): { day: string; items: T[] }[] {
  const dayOf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = item.occurredAt ? dayOf.format(new Date(item.occurredAt)) : "";
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}
