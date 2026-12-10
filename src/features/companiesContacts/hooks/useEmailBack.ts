"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { db } from "@/components/providers/SystemProvider";
import { formatInvoiceNumber } from "@/features/quotesAndBookings/utils/invoiceNumber";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { currentLocation, quoteOfBackPath, safeBackPath } from "../logic/emailBack";

/** This page's path and query, for an email's link to come back to (see emailMessageHref). */
export function useHere(): string {
  const pathname = usePathname();
  const search = useSearchParams();
  return currentLocation(pathname ?? "", search?.toString() ?? "");
}

/**
 * Where an email's page goes back to, and what its link says: the page the email was opened from
 * when its link said so (a quote's Communication tab reads "Back to <the event>"), else the contact's page.
 */
export function useEmailBack(contactUuid: string): { href: string; label: string } {
  const search = useSearchParams();
  const back = safeBackPath(search?.get("back"));
  const quoteId = quoteOfBackPath(back);

  const compiled = useMemo(
    () =>
      db
        .selectFrom("Events")
        .select(["event_name", "invoice_number"])
        .where("id", "=", quoteId ?? "")
        .compile(),
    [quoteId],
  );
  const { data } = useTypedQuery(
    compiled,
    expect<{ event_name: string | null; invoice_number: number | null }>(),
  );

  if (!back) return { href: `/contacts/${contactUuid}`, label: "Back to emails" };
  if (!quoteId)
    return { href: back, label: back.startsWith("/contacts/") ? "Back to emails" : "Back" };
  const event = data?.[0];
  const name = event?.event_name?.trim() || "the event";
  const number = formatInvoiceNumber(event?.invoice_number);
  return { href: back, label: `Back to ${name}${number ? ` (#${number})` : ""}` };
}
