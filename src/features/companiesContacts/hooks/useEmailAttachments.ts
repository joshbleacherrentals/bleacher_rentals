"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { comparePartIds, type EmailAttachmentView } from "../logic/emailAttachments";

type Row = {
  id: string;
  part_id: string | null;
  file_name: string | null;
  content_type: string | null;
  size_bytes: number | null;
  content_id: string | null;
  is_inline: number | null;
};

/** The saved list of an email's files, in their order in the email. Reactive. */
export function useEmailAttachments(emailMessageUuid: string): EmailAttachmentView[] {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("EmailMessageAttachments")
        .select([
          "id",
          "part_id",
          "file_name",
          "content_type",
          "size_bytes",
          "content_id",
          "is_inline",
        ])
        .where("email_message_uuid", "=", emailMessageUuid)
        .compile(),
    [emailMessageUuid],
  );
  const { data } = useTypedQuery(compiled, expect<Row>());

  return useMemo(
    () =>
      (data ?? [])
        .filter((r) => r.part_id)
        .map((r) => ({
          id: r.id,
          partId: r.part_id!,
          fileName: r.file_name || "(unnamed)",
          contentType: r.content_type ?? "application/octet-stream",
          sizeBytes: r.size_bytes,
          contentId: r.content_id,
          isInline: !!r.is_inline,
        }))
        .sort((a, b) => comparePartIds(a.partId, b.partId)),
    [data],
  );
}
