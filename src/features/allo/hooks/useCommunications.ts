"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import {
  toCallView,
  toTextView,
  type AttachmentRow,
  type CallView,
  type CommunicationRow,
  type TextView,
} from "../logic/communicationView";

// A phone number's Allô calls and texts, newest first, read from the local database. Rows are
// matched by the other party's number, so every contact sharing a number sees the same history.
// With no number the queries match nothing.

const NO_NUMBER = "";

function useRows(phoneE164: string | null, kind: "CALL" | "SMS") {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("AlloCommunications")
        .select([
          "id",
          "allo_id",
          "kind",
          "direction",
          "occurred_at",
          "allo_line_e164",
          "handled_by_name",
          "call_result",
          "duration_seconds",
          "recording_duration_seconds",
          "summary",
          "transcript",
          "content",
          "sms_status",
          "message_type",
        ])
        .where("counterparty_e164", "=", phoneE164 ?? NO_NUMBER)
        .where("kind", "=", kind)
        .orderBy("occurred_at", "desc")
        .compile(),
    [phoneE164, kind],
  );
  return useTypedQuery(compiled, expect<CommunicationRow>());
}

export function useCalls(phoneE164: string | null): { calls: CallView[]; isLoading: boolean } {
  const { data, isLoading } = useRows(phoneE164, "CALL");
  const calls = useMemo(() => (data ?? []).map(toCallView), [data]);
  return { calls, isLoading };
}

export function useTexts(phoneE164: string | null): { texts: TextView[]; isLoading: boolean } {
  const { data, isLoading } = useRows(phoneE164, "SMS");

  const attachmentsQuery = useMemo(
    () =>
      db
        .selectFrom("AlloCommunicationAttachments as a")
        .innerJoin("AlloCommunications as c", "c.id", "a.allo_communication_uuid")
        .select([
          "a.allo_communication_uuid as allo_communication_uuid",
          "a.file_name as file_name",
          "a.content_type as content_type",
          "a.file_size_bytes as file_size_bytes",
        ])
        .where("c.counterparty_e164", "=", phoneE164 ?? NO_NUMBER)
        .compile(),
    [phoneE164],
  );
  const attachments = useTypedQuery(attachmentsQuery, expect<AttachmentRow>());

  const texts = useMemo(() => {
    const byText = new Map<string, AttachmentRow[]>();
    for (const a of attachments.data ?? []) {
      if (!a.allo_communication_uuid) continue;
      const list = byText.get(a.allo_communication_uuid) ?? [];
      list.push(a);
      byText.set(a.allo_communication_uuid, list);
    }
    return (data ?? []).map((row) => toTextView(row, byText.get(row.id) ?? []));
  }, [data, attachments.data]);

  return { texts, isLoading: isLoading || attachments.isLoading };
}
