import { validatePaymentSchedule } from "../utils/resolvePaymentSchedule";
import { SupabaseClient } from "@supabase/supabase-js";
import { Database } from "../../../../database.types";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { CreateQuoteState } from "../state/useCreateQuoteStore";
import { syncPaymentInstallments } from "./paymentInstallments";
import { calculateTotals } from "../utils/calculateTotals";
import { normalizeLostFields } from "../utils/lostReason";
import { db } from "@/components/providers/SystemProvider";
import { typedExecute } from "@/lib/powersync/typedQuery";
import { toEventLineItemValues } from "./toEventLineItemValues";
import { postFinanceBookedNotice, shouldNotifyFinanceBooked } from "../utils/notifyFinanceBooked";
import { taxOverrideFlag } from "../utils/taxOverride";
import { pickHueForNewEvent } from "@/features/eventConfiguration/functions/pickEventHue";

/**
 * Insert a new quote. Returns the id of the Events row.
 *
 * `onEventInserted` is called with that id as soon as the Events row is written, before the line
 * items and installments. If a later step throws, the row already exists, so the caller needs the
 * id to switch the form to editing — otherwise every retry would insert one more quote.
 */
export async function createQuoteEvent(
  state: CreateQuoteState,
  supabase: SupabaseClient<Database>,
  currentUserUuid?: string | null,
  onEventInserted?: (eventId: string) => void,
): Promise<string> {
  const scheduleError = state.scheduleError ?? validatePaymentSchedule(state.paymentInstallments);
  if (scheduleError) throw new Error(scheduleError);
  // 1. Address / Venue — see docs/specs/venue-history.md §4.
  //    venueId set ("venue" mode): write venue_uuid only, the
  //    events_sync_address_from_venue trigger sets address_uuid from it.
  //    No venueId ("manual"/"empty" mode): insert this event's own private
  //    Addresses row, exactly as before Venues existed.
  let addressUuid: string | null = null;
  const venueUuid: string | null = state.venueId ?? null;

  if (!venueUuid && state.eventAddressData) {
    addressUuid = crypto.randomUUID();
    await typedExecute(
      db
        .insertInto("Addresses")
        .values({
          id: addressUuid,
          street: state.eventAddressData.street ?? "",
          city: state.eventAddressData.city ?? "",
          state_province: state.eventAddressData.stateProvince ?? "",
          zip_postal: state.eventAddressData.zipPostal || null,
          latitude: state.eventAddressData.lat ?? null,
          longitude: state.eventAddressData.lng ?? null,
          country: state.eventAddressData.country ?? null,
          place_id: state.eventAddressData.placeId ?? null,
        })
        .compile(),
    );
  }

  // 2. Insert Event
  const { taxAmount } = calculateTotals(state.lineItems, state.taxPercent);
  const effectiveTaxCents = state.taxOverrideCents ?? Math.round(taxAmount);
  const contractRevenueCents =
    state.lineItems.reduce((sum, li) => sum + li.lineTotalCents, 0) + effectiveTaxCents;

  const eventUuid = crypto.randomUUID();

  const ownerUserUuid = state.ownerUserUuid ?? currentUserUuid ?? null;

  // Saved now: an event without a hue is drawn solid grey on the dashboard once it is booked.
  const hslHue = await pickHueForNewEvent({
    eventStart: state.eventStart,
    eventEnd: state.eventEnd,
  });

  await typedExecute(
    db
      .insertInto("Events")
      .values({
        id: eventUuid,
        event_name: state.eventName,
        event_start: state.eventStart || null,
        event_end: state.eventEnd || null,
        hsl_hue: hslHue,
        address_uuid: addressUuid,
        venue_uuid: venueUuid,
        event_status: state.status || "draft",
        ...normalizeLostFields(state),
        event_type_uuid: state.eventTypeId || null,
        quote_valid_till: state.quoteValidTill || null,
        contract_revenue_cents: contractRevenueCents,
        tax_percent: state.taxPercent,
        tax_amount_cents: effectiveTaxCents,
        is_tax_overridden: taxOverrideFlag(state.taxOverrideCents),
        lenient: 0,
        must_be_clean: 0,
        deleted: 0,
        notes: state.clientFacingNotes || null,
        internal_notes: state.internalNotes || null,
        external_notes: state.clientFacingNotes || null,
        pickup_instructions: state.pickupInstructions || null,
        dropoff_instructions: state.dropoffInstructions || null,
        created_by_user_uuid: ownerUserUuid,
        contact_uuid: state.contactId || null,
        finance_contact_uuid: state.financeContactId || null,
        sales_office_uuid: state.salesOfficeId || null,
        terms_and_conditions_uuid: state.termsDocumentId || null,
      } as any)
      .compile(),
  );
  onEventInserted?.(eventUuid);

  // The owner's chat subscription is NOT created here. `events_auto_subscribe_owner`
  // (20260709120000) does it server-side on this INSERT, with
  // ON CONFLICT (event_uuid, user_uuid) DO NOTHING.
  //
  // Doing it from here as well used to lose a race with that trigger: PowerSync
  // uploads the Events row first, the trigger inserts the subscription with its
  // own gen_random_uuid(), and the client row — which conflicts on the natural
  // key but not on the primary key the upsert resolves — came back 23505. That
  // code is fatal to the connector, so the write was discarded and the user was
  // told their change could not be saved, on a quote that had saved perfectly.

  // The invoice number is NOT asked for here. The database gives it to the row when this INSERT
  // uploads (trigger `events_assign_invoice_number`, 20261103120000), so it also works offline and
  // no code path can forget it. It reaches this screen with the next sync.
  // Spec: docs/specs/invoice-number-01-assign-in-database.md

  // 3. Insert line items
  if (state.lineItems.length > 0) {
    for (const li of state.lineItems) {
      await typedExecute(
        db
          .insertInto("EventLineItems")
          .values({
            id: crypto.randomUUID(),
            ...toEventLineItemValues(li, eventUuid, state.currency),
            is_price_overridden: li.overridePrice !== false ? 1 : 0,
            is_template: 0,
            deleted: 0,
          } as any)
          .compile(),
      );
    }
  }

  // The installment ids held by the form are NOT reused. A saved draft (`create-quote-draft` in
  // localStorage) keeps them, and a second tab loads the same draft: once the first tab has saved,
  // those ids are taken, and this insert would fail on the unique key of PaymentInstallments with
  // the Events row already written. A new quote has no installments to keep the ids of.
  const freshInstallments = state.paymentInstallments.map((installment) => ({
    ...installment,
    id: crypto.randomUUID(),
  }));
  await syncPaymentInstallments(eventUuid, freshInstallments, state.currency);

  // 5. Log creation via PowerSync local (not Supabase) so it uploads
  //    in the same batch as the Event — avoids FK violation on event_uuid.
  await typedExecute(
    db
      .insertInto("EventChangeLog")
      .values({
        id: crypto.randomUUID(),
        event_uuid: eventUuid,
        changed_by_user_uuid: currentUserUuid ?? null,
        field_name: "event_name",
        prev_value: null,
        next_value: state.eventName,
        action_type: "create",
        changed_at: new Date().toISOString(),
      } as any)
      .compile(),
  );

  if (shouldNotifyFinanceBooked(null, state.status || "draft")) {
    postFinanceBookedNotice(eventUuid);
  }

  return eventUuid;
}
