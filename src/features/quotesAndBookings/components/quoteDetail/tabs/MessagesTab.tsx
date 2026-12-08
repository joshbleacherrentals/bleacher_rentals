"use client";

import type { QuotesBookingsCapabilities } from "@/features/userAccess/logic/getQuotesBookingsCapabilities";
import { QuoteActivities } from "./QuoteActivities";

/**
 * Messages tab on quote detail (and the accountant's invoice page): one timeline of the quote's
 * internal chat and the emails, calls and texts with its contacts. quoteId is the event uuid;
 * internal chat is scoped one thread per event.
 */
export function MessagesTab({
  quoteId,
  can,
}: {
  quoteId: string;
  can: Pick<QuotesBookingsCapabilities, "useInternalChat">;
}) {
  return <QuoteActivities quoteId={quoteId} canUseInternalChat={can.useInternalChat} />;
}
