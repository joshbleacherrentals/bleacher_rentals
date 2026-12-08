"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EventInternalChat } from "@/features/eventChat/components/EventInternalChat";
import type { QuotesBookingsCapabilities } from "@/features/userAccess/logic/getQuotesBookingsCapabilities";
import { useQueryChoice } from "@/hooks/useQueryChoice";
import { QuoteContactActivities } from "./QuoteContactActivities";

const MESSAGE_TABS = ["internal", "external"] as const;

/**
 * Messages tab on quote detail — split into Internal (team chat) and External (the emails, calls
 * and texts with the quote's contacts). quoteId is the event uuid; internal chat is scoped one
 * thread per event. Which of the two is open is kept in the URL (?messages=external).
 */
export function MessagesTab({
  quoteId,
  can,
}: {
  quoteId: string;
  can: Pick<QuotesBookingsCapabilities, "useInternalChat">;
}) {
  const [open, setOpen] = useQueryChoice("messages", MESSAGE_TABS, "internal");
  return (
    <Tabs value={open} onValueChange={setOpen}>
      <TabsList className="bg-gray-100 p-1 rounded-lg h-auto gap-0 w-auto inline-flex mb-5">
        <TabsTrigger
          value="internal"
          className="rounded-md text-sm px-5 py-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-gray-900 text-gray-500 font-medium transition-all"
        >
          Internal
        </TabsTrigger>
        <TabsTrigger
          value="external"
          className="rounded-md text-sm px-5 py-1.5 data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-gray-900 text-gray-500 font-medium transition-all"
        >
          External
        </TabsTrigger>
      </TabsList>

      {/* Internal: admin/AM/accountant team chat — not visible on public quote page */}
      <TabsContent value="internal">
        {can.useInternalChat ? (
          <EventInternalChat eventUuid={quoteId} />
        ) : (
          <p className="text-sm text-gray-500 py-8 text-center">
            Internal chat is available to admins, account managers and accountants only.
          </p>
        )}
      </TabsContent>

      {/* External: emails, calls and texts with the quote's main and finance contacts */}
      <TabsContent value="external">
        <QuoteContactActivities quoteId={quoteId} />
      </TabsContent>
    </Tabs>
  );
}
