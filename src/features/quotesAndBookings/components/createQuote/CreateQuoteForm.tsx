"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCreateQuoteStore,
  hasUnsavedChanges,
  captureQuoteBaseline,
  type CreateQuoteState,
} from "../../state/useCreateQuoteStore";
import { QuoteDetailsSection } from "./sections/QuoteDetailsSection";
import { ClientInfoSection } from "./sections/ClientInfoSection";
import { EventDetailsSection } from "./sections/EventDetailsSection";
import { LineItemsSection } from "./sections/LineItemsSection";
import { TotalsDisplay } from "./sections/TotalsDisplay";

import { NotesSection } from "./sections/NotesSection";
import { PaymentScheduleSection } from "./sections/PaymentScheduleSection";
import { TermsSection } from "./sections/TermsSection";
import { AddLineItemModal } from "./modals/AddLineItemModal";
import { EditPaymentScheduleModal } from "./modals/EditPaymentScheduleModal";
import { createQuoteEvent } from "../../db/createQuoteEvent";
import { updateQuoteEvent } from "../../db/updateQuoteEvent";
import type { AddedFile } from "../sendQuote/sendQuoteFlow";
import { logQuoteSentLocal } from "../../db/logQuoteSentLocal";
import { fetchLineItemsForEvent } from "../../db/fetchLineItems";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { createErrorToast, createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { useAutoTax } from "../../hooks/useAutoTax";
import { getTaxSaveBlock, taxBlockMessage } from "../../utils/taxSaveGate";
import { QuoteActionButtons } from "./QuoteActionButtons";
import { useCurrentUserUuid } from "../../hooks/useCurrentUserUuid";
import { triage } from "@/features/alerts/triage";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { useQuotesBookingsCapabilities } from "../../hooks/useQuotesBookingsCapabilities";
import { useNavigationGuard } from "../../hooks/useNavigationGuard";
import { UnsavedChangesDialog } from "./modals/UnsavedChangesDialog";
import { PriceChangeDialog } from "./modals/PriceChangeDialog";
import { summarizePriceReview, type PriceReview } from "../../utils/linePrice";
import { draftSaveDefaults, validateQuoteForSend } from "../../utils/quoteValidation";
import { validateLostReason } from "../../utils/lostReason";
import { cleanRecipients, type SendQuoteInput } from "../../utils/sendQuote";
import { SendQuoteDialog } from "../sendQuote/SendQuoteDialog";

export function CreateQuoteForm() {
  const router = useRouter();
  const resetForm = useCreateQuoteStore((s) => s.resetForm);
  const editingEventId = useCreateQuoteStore((s) => s.editingEventId);
  const supabase = useClerkSupabaseClient();
  const currentUserUuid = useCurrentUserUuid();
  const [saving, setSaving] = useState(false);
  const currency = useCreateQuoteStore((s) => s.currency);
  // Set while a save waits for the person to approve prices that differ from the saved ones.
  const [priceReview, setPriceReview] = useState<
    (PriceReview & { resolve: (ok: boolean) => void }) | null
  >(null);
  const [sendTarget, setSendTarget] = useState<{ eventId: string; recipients: string[] } | null>(
    null,
  );
  const perms = usePermissionsStore();
  // Who may move the first installment's date: an admin or an accountant. The write and its Log row
  // follow the same flag the editor window uses (docs/specs/payment-schedule-admin-accountant-edit.md).
  const can = useQuotesBookingsCapabilities();
  // Review-gating disabled per boss feedback — all AMs can send quotes
  // const canSendDirectly = perms.isAdmin || perms.leadZoneIds.length > 0;
  const canSendDirectly = perms.isAdmin || perms.isAccountManager;

  // Auto-fetch tax from QBO when office + address are set
  const { qboError, countryMismatch, retry: retryTax } = useAutoTax();

  // Saving before the rate is known would save the quote with no tax, so every path that writes
  // the quote (Save, Preview PDF, Send Quote, the unsaved-changes dialog) waits for it. A tax typed
  // by hand is the way out when QuickBooks cannot be reached.
  const taxLoading = useCreateQuoteStore((s) => s.taxLoading);
  const taxOverrideCents = useCreateQuoteStore((s) => s.taxOverrideCents);
  const taxBlock = getTaxSaveBlock({
    loading: taxLoading,
    qboError,
    countryMismatch,
    taxOverrideCents,
  });

  /** True (after telling the user why) when the tax is not known and nothing may be saved. */
  const refuseWhileTaxUnknown = (): boolean => {
    if (!taxBlock) return false;
    createErrorToastNoThrow([taxBlockMessage(taxBlock) ?? "The tax is not known yet."]);
    return true;
  };

  const isEditing = !!editingEventId;

  // Marking a quote lost is the last moment the reason can be captured, so it
  // gates every write — including the draft Save, which blocks on nothing else.
  const validateLost = (): boolean => {
    const errors = validateLostReason(useCreateQuoteStore.getState());
    // No-throw: this is a refusal to save, not a failure — the caller decides
    // what happens next (stay on the page, keep the guard dialog open).
    if (errors.length > 0) createErrorToastNoThrow(errors);
    return errors.length === 0;
  };

  // Full completeness check — required before a quote can be sent or previewed.
  const validateRequiredFields = (): boolean => {
    const result = validateQuoteForSend(useCreateQuoteStore.getState());
    if (!result.ok) createErrorToast(result.errors);
    return result.ok;
  };

  const handleCancel = () => {
    resetForm();
    captureQuoteBaseline(); // explicit exit — don't trip the unsaved-changes guard
    if (isEditing) {
      router.push(`/quotes-bookings/${editingEventId}`);
    } else {
      router.push("/quotes-bookings");
    }
  };

  /**
   * Before an existing quote is overwritten: if any line's price differs from the saved one — a
   * matrix price that moved, a changed event type or dates, or a price typed here — show the
   * change and wait for a yes. Resolves true when it is fine to save. A new quote has nothing
   * saved to differ from.
   */
  const confirmPriceChanges = async (): Promise<boolean> => {
    if (!isEditing) return true;
    let review: PriceReview;
    try {
      const stored = await fetchLineItemsForEvent(editingEventId);
      review = summarizePriceReview(stored, useCreateQuoteStore.getState().lineItems);
    } catch (error) {
      // A safety net, not a gate: failing to read must not stop the quote from being saved.
      console.error("Could not compare line item prices before saving:", error);
      return true;
    }
    if (review.changes.length === 0) return true;
    return new Promise<boolean>((resolve) => setPriceReview({ ...review, resolve }));
  };

  const settlePriceReview = (approved: boolean) => {
    priceReview?.resolve(approved);
    setPriceReview(null);
  };

  /**
   * Insert a new quote. The form switches to editing the moment the Events row exists — not when
   * the whole create returns. If a later step (line items, installments) fails, the quote is
   * already saved, and the next Save must UPDATE it instead of inserting another one.
   */
  const createQuote = (state: CreateQuoteState) =>
    createQuoteEvent(state, supabase, currentUserUuid ?? perms.userId, (eventId) =>
      useCreateQuoteStore.getState().setField("editingEventId", eventId),
    );

  /**
   * Persist the quote without navigating — a draft has no required fields,
   * so this always succeeds unless the write itself fails. Returns the event
   * id on success (used by the Save button and the unsaved-changes guard),
   * or null on error.
   */
  const persistQuote = async (): Promise<string | null> => {
    if (refuseWhileTaxUnknown()) return null;
    if (!validateLost()) return null;
    if (!(await confirmPriceChanges())) return null;
    setSaving(true);
    try {
      // event_name/start/end are NOT NULL columns — default a blank one so an
      // otherwise-empty draft can still be saved. Only affects what's written;
      // the visible form fields are left alone.
      const formState = useCreateQuoteStore.getState();
      const state = { ...formState, ...draftSaveDefaults(formState) };
      let eventId: string;
      if (isEditing) {
        await updateQuoteEvent(editingEventId, state, supabase, currentUserUuid ?? perms.userId, {
          firstDateEditable: can.editPaymentSchedule,
        });
        eventId = editingEventId;
      } else {
        eventId = await createQuote(state);
      }
      void triage("Events", { id: eventId }, supabase);
      createSuccessToast([isEditing ? "Quote updated." : "Quote draft saved."]);
      resetForm();
      captureQuoteBaseline(); // form is clean again — no spurious leave prompt
      return eventId;
    } catch (error) {
      createErrorToastNoThrow([
        (error as Error).message || "Could not save the quote. Your draft has been retained.",
      ]);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    const eventId = await persistQuote();
    if (eventId) router.push(`/quotes-bookings/${eventId}`);
  };

  // Unsaved-changes guard for in-app navigation (sidebar, links, back button).
  const guard = useNavigationGuard(() => hasUnsavedChanges() && !saving);

  const handleGuardSave = async () => {
    const eventId = await persistQuote();
    if (eventId) guard.confirm();
    else guard.cancel(); // validation failed — stay so the user can fix it
  };

  const handleGuardDiscard = () => {
    resetForm();
    captureQuoteBaseline();
    guard.confirm();
  };

  const handlePreviewPdf = async () => {
    if (refuseWhileTaxUnknown()) return;
    if (!validateLost() || !validateRequiredFields()) return;
    if (!(await confirmPriceChanges())) return;
    setSaving(true);
    try {
      const state = useCreateQuoteStore.getState();
      let eventId: string;
      if (isEditing) {
        await updateQuoteEvent(editingEventId, state, supabase, currentUserUuid ?? perms.userId, {
          firstDateEditable: can.editPaymentSchedule,
        });
        eventId = editingEventId;
      } else {
        // createQuote also sets editingEventId, so later saves UPDATE this quote, not INSERT.
        eventId = await createQuote(state);
      }
      void triage("Events", { id: eventId }, supabase);
      // Open preview in new tab, keep form open
      window.open(`/quotes-bookings/${eventId}/preview`, "_blank");
    } catch (error) {
      createErrorToastNoThrow([
        (error as Error).message || "Could not save the quote. Your draft has been retained.",
      ]);
    } finally {
      setSaving(false);
    }
  };

  // Sending is two steps: save the quote as it stands (so the preview can be built from it), then
  // review it in SendQuoteDialog. The status only becomes "quoted" when Send is pressed.
  const handleSendQuote = async () => {
    if (refuseWhileTaxUnknown()) return;
    if (!validateLost() || !validateRequiredFields()) return;

    const state = useCreateQuoteStore.getState();
    const recipients = cleanRecipients([state.companyEmail, state.financeContactEmail]);
    if (recipients.length === 0) {
      createErrorToast(["Add a contact email before sending."]);
      return;
    }

    if (!(await confirmPriceChanges())) return;
    setSaving(true);
    try {
      let eventId: string;
      if (isEditing) {
        await updateQuoteEvent(editingEventId, state, supabase, currentUserUuid ?? perms.userId, {
          firstDateEditable: can.editPaymentSchedule,
        });
        eventId = editingEventId;
      } else {
        // createQuote also sets editingEventId, so later saves UPDATE this quote, not INSERT.
        eventId = await createQuote(state);
      }
      void triage("Events", { id: eventId }, supabase);
      setSendTarget({ eventId, recipients });
    } catch (error) {
      createErrorToastNoThrow([
        (error as Error).message || "Could not save the quote. Your draft has been retained.",
      ]);
    } finally {
      setSaving(false);
    }
  };

  const markQuoted = async () => {
    if (!sendTarget) return;
    useCreateQuoteStore.getState().setField("status", "quoted");
    await updateQuoteEvent(
      sendTarget.eventId,
      useCreateQuoteStore.getState(),
      supabase,
      currentUserUuid ?? perms.userId,
      { firstDateEditable: can.editPaymentSchedule },
    );
    void triage("Events", { id: sendTarget.eventId }, supabase);
  };

  const handleSent = (sent: SendQuoteInput, addedFiles: AddedFile[]) =>
    logQuoteSentLocal({
      eventId: sendTarget!.eventId,
      recipients: { to: sent.to, cc: sent.cc, bcc: sent.bcc },
      currentUserUuid: currentUserUuid ?? perms.userId,
      addedFiles,
    });

  const handleSendDone = () => {
    const eventId = sendTarget?.eventId;
    resetForm();
    captureQuoteBaseline();
    if (eventId) router.push(`/quotes-bookings/${eventId}`);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">{isEditing ? "Edit Quote" : "Create Quote"}</h1>
        <button
          onClick={handleCancel}
          className="p-2 text-gray-500 hover:text-gray-700 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {countryMismatch && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 mb-4">
          <span className="font-semibold">
            Sales Office and event address are in different countries.
          </span>{" "}
          {countryMismatch === "cad-office-us-address"
            ? "This is a Canadian (CAD) Sales Office, but the event address is in the US."
            : "This is a US (USD) Sales Office, but the event address is in Canada."}{" "}
          Tax cannot be calculated — pick a Sales Office in the same country as the event, or enter
          the tax manually. The quote cannot be saved until then.
        </div>
      )}

      {qboError && (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 mb-4">
          Failed to load tax data from QuickBooks, so the quote cannot be saved yet. Retry, or enter
          the tax manually (the pencil next to Tax). Make sure QuickBooks is connected to this Sales
          Office. If you have access,{" "}
          <a href="/quickbooks" className="underline font-semibold hover:text-red-800">
            go to the QuickBooks page
          </a>{" "}
          to authenticate a connection.
          <div className="mt-2">
            <button
              type="button"
              onClick={retryTax}
              className="px-3 py-1 text-xs font-semibold text-red-700 border border-red-300 rounded-sm bg-white hover:bg-red-100 transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <div className="space-y-8">
        <QuoteDetailsSection />
        <ClientInfoSection />
        <EventDetailsSection />

        <LineItemsSection />
        <TotalsDisplay />

        <PaymentScheduleSection />
        <NotesSection />
        <TermsSection />
      </div>

      <QuoteActionButtons
        saving={saving}
        taxBlock={taxBlock}
        canSendDirectly={canSendDirectly}
        onCancel={handleCancel}
        onSave={handleSave}
        onPreviewPdf={handlePreviewPdf}
        onSendQuote={handleSendQuote}
      />

      <AddLineItemModal />
      <EditPaymentScheduleModal />
      {sendTarget && (
        <SendQuoteDialog
          open
          onOpenChange={(open) => !open && setSendTarget(null)}
          eventId={sendTarget.eventId}
          recipientEmails={sendTarget.recipients}
          onBeforeSend={markQuoted}
          onSent={handleSent}
          onDone={handleSendDone}
        />
      )}
      {priceReview && (
        <PriceChangeDialog
          open
          currency={currency}
          changes={priceReview.changes}
          totalBeforeCents={priceReview.totalBeforeCents}
          totalAfterCents={priceReview.totalAfterCents}
          onConfirm={() => settlePriceReview(true)}
          onCancel={() => settlePriceReview(false)}
        />
      )}
      <UnsavedChangesDialog
        open={guard.isBlocking}
        saving={saving}
        onSave={handleGuardSave}
        onDiscard={handleGuardDiscard}
        onCancel={guard.cancel}
      />
    </div>
  );
}
