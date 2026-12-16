"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { softDeleteEvent } from "../../db/softDeleteEvent";
import { useEventLineItems } from "../../hooks/useEventLineItems";
import { useQuoteDetail } from "../../hooks/useQuoteDetail";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { ContractTab } from "./tabs/ContractTab";
import { BillingTab } from "./tabs/BillingTab";
import { FilesTab } from "./tabs/FilesTab";
import { LogTab } from "./tabs/LogTab";
import { MessagesTab } from "./tabs/MessagesTab";
import { SubmissionTab } from "./tabs/SubmissionTab";
import { useLeadSubmission } from "../../hooks/useLeadSubmission";
import { showsSigningLikelihood } from "../../utils/signingLikelihood";
import { BookedAtButton } from "./BookedAtButton";
import { SigningLikelihoodButton } from "./SigningLikelihoodButton";
import { OpenApButton } from "./OpenApButton";
import { QuoteActionBar } from "./QuoteActionBar";
import { QuoteStatusButton } from "./QuoteStatusButton";
import { QuoteTabBar } from "./QuoteTabBar";
import { InvoiceAttentionBanner } from "./invoice/InvoiceAttentionBanner";
import { useQuotesBookingsCapabilities } from "../../hooks/useQuotesBookingsCapabilities";
import { useGoBackOrTo } from "../../hooks/useGoBackOrTo";
import { useEventCurrency } from "../../hooks/useEventCurrency";
import { quoteSubtitle } from "../../utils/quoteSubtitle";
import { formatMoney } from "../../utils/formatMoney";
import { useCurrentEventStore } from "@/features/eventConfiguration/state/useCurrentEventStore";
import { loadEventForModal } from "@/features/eventConfiguration/functions/loadEventForModal";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
// import { canSendQuote } from "@/features/userAccess/logic/canEditOwnedEntity";
import { getAmRoleForZone } from "@/features/userAccess/logic/getAmRoleForZone";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { logQuoteSentLocal } from "../../db/logQuoteSentLocal";
import { changeQuoteStatus } from "../../db/changeQuoteStatus";
import { statusAfterSend } from "../../utils/statusTransitions";
import { SendQuoteDialog } from "../sendQuote/SendQuoteDialog";
import { cleanRecipients, type SendKind } from "../../utils/sendQuote";
import { formatInvoiceNumber } from "../../utils/invoiceNumber";
// import { requestReview } from "@/features/alerts/requestReview";
// import { ClipboardCheck } from "lucide-react";
import { DateTime } from "luxon";

const QUOTE_TABS = ["contract", "billing", "files", "log", "messages", "submission"] as const;
type QuoteTab = (typeof QUOTE_TABS)[number];

function isQuoteTab(tab: string | null): tab is QuoteTab {
  return QUOTE_TABS.includes(tab as QuoteTab);
}

export function QuoteDetailView({ eventId }: { eventId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supabase = useClerkSupabaseClient();
  // The quote, read reactively: it follows an edit made in another tab (docs/specs/quote-detail-01).
  const { quote, isLoading: loading } = useQuoteDetail(eventId);
  const [deleting, setDeleting] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  // Which email the send dialog is for: Send to Client, or the rejection offered after Lost.
  const [sendKind, setSendKind] = useState<SendKind>("quote");

  const perms = usePermissionsStore();
  // What this user may do on this quote. Worked out once here and handed down: no component below
  // asks who the user is.
  const can = useQuotesBookingsCapabilities({ createdByUserId: quote?.createdByUserUuid });
  // Back to wherever the card was opened from (the list, /accountant), or to the list if nowhere.
  const goBack = useGoBackOrTo();

  // Active tab stays in sync with ?tab=… (deep links from chat notifications, shareable URLs).
  const activeTab = useMemo(() => {
    const tab = searchParams.get("tab");
    return isQuoteTab(tab) ? tab : "contract";
  }, [searchParams]);

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isQuoteTab(tab)) return;

      const params = new URLSearchParams(searchParams.toString());
      if (tab === "contract") {
        params.delete("tab");
      } else {
        params.set("tab", tab);
      }

      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Get the bleacher zone for this event (via BleacherEvents → Bleachers)
  const eventZoneCompiled = useMemo(
    () =>
      db
        .selectFrom("BleacherEvents as be")
        .innerJoin("Bleachers as b", "b.id", "be.bleacher_uuid")
        .select(["b.zone_uuid as zone_uuid"])
        .where("be.event_uuid", "=", eventId)
        .limit(1)
        .compile(),
    [eventId],
  );
  const { data: eventZoneRows } = useTypedQuery(
    eventZoneCompiled,
    expect<{ zone_uuid: string | null }>(),
  );
  const eventZoneUuid = eventZoneRows?.[0]?.zone_uuid ?? null;

  // Deletion info from EventChangeLog
  const deleteLogCompiled = useMemo(
    () =>
      db
        .selectFrom("EventChangeLog as cl")
        .leftJoin("Users as u", "cl.changed_by_user_uuid", "u.id")
        .select([
          "cl.changed_at as changed_at",
          "u.first_name as first_name",
          "u.last_name as last_name",
        ])
        .where("cl.event_uuid", "=", eventId)
        .where("cl.field_name", "=", "deleted")
        .where("cl.action_type", "=", "status_change")
        .orderBy("cl.changed_at", "desc")
        .limit(1)
        .compile(),
    [eventId],
  );
  const { data: deleteLogRows } = useTypedQuery(
    deleteLogCompiled,
    expect<{ changed_at: string | null; first_name: string | null; last_name: string | null }>(),
  );

  // Line items from PowerSync (reactive)
  const { lineItems } = useEventLineItems(eventId);
  const currency = useEventCurrency(eventId);
  // The website form submission, for quotes created from it (docs: Events.lead_submission).
  const { sections: submissionSections } = useLeadSubmission(eventId);

  const contractTotalCents = useMemo(() => {
    const lineTotal = lineItems.reduce((sum, li) => sum + li.valueCents * li.quantity, 0);
    const tax = quote?.taxAmountCents ?? 0;
    return lineTotal + tax;
  }, [lineItems, quote?.taxAmountCents]);

  const handleOpenInDashboard = async () => {
    await loadEventForModal(eventId, "dashboard");
    router.push("/dashboard");
  };

  const handleDelete = async () => {
    if (
      !confirm("Are you sure you want to delete this quote? This action can be undone by an admin.")
    )
      return;
    setDeleting(true);
    const ok = await softDeleteEvent(eventId, supabase, perms.userId);
    if (ok) {
      createSuccessToast(["Quote deleted."]);
      goBack();
    }
    setDeleting(false);
  };

  const sendRecipients = cleanRecipients([quote?.contact?.email, quote?.financeContact?.email]);
  const sendStatus = statusAfterSend(sendKind, quote?.eventStatus ?? null);

  const handleSendToClient = () => {
    if (sendRecipients.length === 0) {
      createErrorToast([
        "No contact email found. Please add a contact with an email address first.",
      ]);
      return;
    }
    setSendKind("quote");
    setSendDialogOpen(true);
  };

  // Right after the quote is marked Lost, offer the rejection email. Skipping it is a click on
  // "Don't send", so it is hard to forget. Only for those who may email the client; with no contact
  // email the dialog opens anyway and says so.
  const handleMarkedLost = () => {
    if (!can.sendToClient) return;
    setSendKind("rejection");
    setSendDialogOpen(true);
  };

  // Review-gating disabled per boss feedback — all AMs can send quotes
  // const canSend = canSendQuote({
  //   isAdmin: perms.isAdmin,
  //   leadZoneIds: perms.leadZoneIds,
  // });
  // Who may send is `can.sendToClient` (getQuotesBookingsCapabilities).

  // Review-request flow disabled per boss feedback — kept for future use
  // const handleRequestQuoteReview = async () => {
  //   if (!quote || !eventZoneUuid) return;
  //   try {
  //     await requestReview({
  //       entityUuid: eventId,
  //       entityType: "event",
  //       bleacherZoneUuid: eventZoneUuid,
  //       message: `Review requested for Quote "${quote.eventName}"`,
  //       entityDescription: `Quote – ${quote.eventName}`,
  //     });
  //     createSuccessToast(["Review request sent to Lead Account Manager"]);
  //   } catch (error) {
  //     createErrorToast(["Failed to request review:", String(error)]);
  //   }
  // };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-gray-500">Loading quote...</p>
      </div>
    );
  }

  if (!quote) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-gray-500">Quote not found</p>
        <button onClick={goBack} className="text-sm text-darkBlue underline cursor-pointer">
          Back to Quotes & Bookings
        </button>
      </div>
    );
  }

  const isDeleted = quote.deleted;
  const subtitle = quoteSubtitle(quote);
  const deleteLog = deleteLogRows?.[0] ?? null;
  const deletedAtFormatted = deleteLog?.changed_at
    ? DateTime.fromISO(deleteLog.changed_at).toFormat("MMM d, yyyy 'at' h:mm a")
    : null;
  const deletedByName =
    [deleteLog?.first_name, deleteLog?.last_name].filter(Boolean).join(" ") || null;

  return (
    <div>
      {isDeleted && (
        <div className="bg-red-50 border border-red-200 px-6 py-3 text-sm text-red-800 flex items-center gap-2">
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>
            This quote was deleted
            {deletedByName ? ` by ${deletedByName}` : ""}
            {deletedAtFormatted ? ` on ${deletedAtFormatted}` : ""}
          </span>
        </div>
      )}
      {/* Accountants only, and not on a deleted quote, which has its own notice. */}
      {can.seeInvoiceAlerts && !isDeleted && <InvoiceAttentionBanner eventId={eventId} />}

      {/* Header */}
      <div className="bg-linear-to-r from-gray-800 to-gray-600 text-white px-6 py-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold">
            {quote.invoiceNumber != null
              ? `${quote.eventName} (#${formatInvoiceNumber(quote.invoiceNumber)})`
              : quote.eventName}
          </h1>
          {subtitle && <p className="text-sm text-white/70 mt-0 mb-4">{subtitle}</p>}
        </div>
        {/* Admin and accountant: a link to the invoice page of this quote, in a new tab. */}
        {can.openAp && <OpenApButton eventId={eventId} />}
      </div>

      {/* Tab bar */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-0">
        <QuoteTabBar showSubmission={submissionSections !== null} />

        <div className="bg-white px-6 py-6 rounded-b-lg">
          <TabsContent value="contract">
            <div className="flex items-center justify-end gap-3 mb-6">
              {/* New and Quote Sent quotes only, for everyone who sees the page; only whoever may
                  edit the quote (Edit and Delete's rule) gets the button, on a deleted one nobody. */}
              {showsSigningLikelihood(quote.eventStatus) && (
                <SigningLikelihoodButton
                  eventId={eventId}
                  value={quote.signingLikelihood}
                  canEdit={can.manageQuote && !isDeleted}
                />
              )}
              {/* Booked quotes only, for whoever may edit the quote: puts back a booked date that
                  was lost when the event moved between statuses. */}
              {quote.eventStatus === "booked" && can.manageQuote && !isDeleted && (
                <BookedAtButton
                  eventId={eventId}
                  bookedAt={quote.bookedAt}
                  supabase={supabase}
                  userId={perms.userId}
                />
              )}
              <QuoteStatusButton
                eventId={eventId}
                status={quote.eventStatus}
                hasLeadSubmission={quote.hasLeadSubmission}
                hideLeadAlert={quote.hideLeadAlert}
                createdAt={quote.createdAt}
                canChange={can.changeStatus && !isDeleted}
                refreshAlerts={can.refreshAlerts}
                supabase={supabase}
                userId={perms.userId}
                onMarkedLost={handleMarkedLost}
              />
              <span className="text-sm font-bold">{formatMoney(contractTotalCents, currency)}</span>
              <span className="text-xs text-gray-500">Contract Total</span>
              <QuoteActionBar
                can={can}
                isDeleted={isDeleted}
                deleting={deleting}
                onOpenInDashboard={handleOpenInDashboard}
                onEdit={() => router.push(`/quotes-bookings/${quote.id}/edit`)}
                onDelete={handleDelete}
                onSendToClient={handleSendToClient}
              />
              {/* Review-request button disabled per boss feedback — kept for future use
              {!canSend && perms.isAccountManager && (
                <button
                  onClick={handleRequestQuoteReview}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-300 rounded-sm hover:bg-amber-100 transition cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  Request Review
                </button>
              )} */}
            </div>
            <ContractTab quote={quote} />
          </TabsContent>
          <TabsContent value="billing">
            <BillingTab quote={quote} contractTotalCents={contractTotalCents} can={can} />
          </TabsContent>
          <TabsContent value="files">
            <FilesTab quoteId={quote.id} />
          </TabsContent>
          <TabsContent value="log">
            <LogTab quoteId={quote.id} />
          </TabsContent>
          <TabsContent value="messages">
            <MessagesTab quoteId={quote.id} can={can} />
          </TabsContent>
          <TabsContent value="submission">
            <SubmissionTab sections={submissionSections} />
          </TabsContent>
        </div>
      </Tabs>
      <SendQuoteDialog
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        eventId={eventId}
        recipientEmails={sendRecipients}
        kind={sendKind}
        // Sending a New quote makes it Quote Sent, as Send on the quote form does.
        onBeforeSend={
          sendStatus
            ? () =>
                changeQuoteStatus(
                  {
                    eventId,
                    from: quote.eventStatus,
                    to: sendStatus,
                    refreshAlerts: can.refreshAlerts,
                  },
                  supabase,
                  perms.userId,
                )
            : undefined
        }
        onSent={(sent, addedFiles) =>
          logQuoteSentLocal({
            eventId,
            recipients: { to: sent.to, cc: sent.cc, bcc: sent.bcc },
            currentUserUuid: perms.userId,
            addedFiles,
            kind: sendKind,
          })
        }
      />
    </div>
  );
}
