"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";

type Row = {
  id: string;
  mailbox: string | null;
  google_id: string | null;
  subject: string | null;
  from_address: string | null;
  to_addresses: string | null;
  cc_addresses: string | null;
  date: string | null;
  direction: string | null;
  details_id: string | null;
};

export type EmailMessageView = {
  id: string;
  /**
   * The mailbox holding this copy, and Gmail's id for it: what it takes to read the email from
   * Gmail. Empty only if the row is missing them, which the database does not allow.
   */
  mailbox: string;
  googleId: string;
  subject: string;
  from: string;
  to: string;
  cc: string;
  /** ISO time, or null. */
  date: string | null;
  direction: "sent" | "received";
  /**
   * The saved body's id (EmailMessageDetails), or null until the server has saved it. The body
   * itself is not synced: read it with useEmailBody.
   */
  detailsId: string | null;
};

/**
 * One saved email's headers, and whether its body is saved. Reactive: once the server saves the
 * body, detailsId fills in by itself.
 */
export function useEmailMessage(emailMessageUuid: string): {
  email: EmailMessageView | null;
  isLoading: boolean;
} {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("EmailMessages as em")
        .select([
          "em.id as id",
          "em.mailbox as mailbox",
          "em.google_id as google_id",
          "em.subject as subject",
          "em.from_address as from_address",
          "em.to_addresses as to_addresses",
          "em.cc_addresses as cc_addresses",
          "em.date as date",
          "em.direction as direction",
          "em.email_message_details_uuid as details_id",
        ])
        .where("em.id", "=", emailMessageUuid)
        .compile(),
    [emailMessageUuid],
  );

  const { data, isLoading } = useTypedQuery(compiled, expect<Row>());

  const email = useMemo((): EmailMessageView | null => {
    const row = data?.[0];
    if (!row) return null;
    const parsed = row.date ? new Date(row.date) : null;
    return {
      id: row.id,
      mailbox: row.mailbox ?? "",
      googleId: row.google_id ?? "",
      subject: row.subject?.trim() || "(no subject)",
      from: row.from_address ?? "",
      to: row.to_addresses ?? "",
      cc: row.cc_addresses ?? "",
      date: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : null,
      direction: row.direction === "sent" ? "sent" : "received",
      detailsId: row.details_id,
    };
  }, [data]);

  return { email, isLoading };
}
