"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { quoteContactChoices, type QuoteContactChoice } from "../utils/quoteContactChoices";

type Row = {
  contact_id: string | null;
  contact_first_name: string | null;
  contact_last_name: string | null;
  finance_id: string | null;
  finance_first_name: string | null;
  finance_last_name: string | null;
};

/** The quote's main and finance contacts as buttons for its External messages, read reactively. */
export function useQuoteContactChoices(eventUuid: string): {
  choices: QuoteContactChoice[];
  isLoading: boolean;
} {
  const compiled = useMemo(
    () =>
      db
        .selectFrom("Events as e")
        .leftJoin("Contacts as ct", "e.contact_uuid", "ct.id")
        .leftJoin("Contacts as fc", "e.finance_contact_uuid", "fc.id")
        .select([
          "ct.id as contact_id",
          "ct.first_name as contact_first_name",
          "ct.last_name as contact_last_name",
          "fc.id as finance_id",
          "fc.first_name as finance_first_name",
          "fc.last_name as finance_last_name",
        ])
        .where("e.id", "=", eventUuid)
        .compile(),
    [eventUuid],
  );
  const { data, isLoading } = useTypedQuery(compiled, expect<Row>());
  const row = data?.[0];

  const choices = useMemo(
    () =>
      row
        ? quoteContactChoices(
            row.contact_id
              ? {
                  id: row.contact_id,
                  firstName: row.contact_first_name ?? "",
                  lastName: row.contact_last_name,
                }
              : null,
            row.finance_id
              ? {
                  id: row.finance_id,
                  firstName: row.finance_first_name ?? "",
                  lastName: row.finance_last_name,
                }
              : null,
          )
        : [],
    [row],
  );
  return { choices, isLoading };
}
