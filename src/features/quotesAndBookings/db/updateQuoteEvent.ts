import { validatePaymentSchedule } from "../utils/resolvePaymentSchedule";
import { SupabaseClient } from "@supabase/supabase-js";
import { Database } from "../../../../database.types";
import { createErrorToast } from "@/components/toasts/ErrorToast";
import { CreateQuoteState } from "../state/useCreateQuoteStore";
import { syncPaymentInstallments } from "./paymentInstallments";
import { calculateTotals } from "../utils/calculateTotals";
import {
  logEventChanges,
  logLineItemChanges,
  TRACKED_FIELDS,
  SimpleLineItem,
} from "./logEventChanges";
import { normalizeLostFields } from "../utils/lostReason";
import { db } from "@/components/providers/SystemProvider";
import { typedExecute, typedGetAll, expect } from "@/lib/powersync/typedQuery";
import { shouldReuseExistingAddressRow } from "@/features/venues/logic/shouldReuseExistingAddressRow";
import { syncEventLineItems } from "./eventLineItems";
import { postFinanceBookedNotice, shouldNotifyFinanceBooked } from "../utils/notifyFinanceBooked";
import { requestInvoiceCheck } from "../utils/requestInvoiceCheck";
import { taxOverrideFlag } from "../utils/taxOverride";

type OldEventRow = {
  event_name: string | null;
  event_start: string | null;
  event_end: string | null;
  event_status: string | null;
  lost_reason: string | null;
  lost_reason_note: string | null;
  event_type_uuid: string | null;
  contact_uuid: string | null;
  finance_contact_uuid: string | null;
  address_uuid: string | null;
  venue_uuid: string | null;
  sales_office_uuid: string | null;
  terms_and_conditions_uuid: string | null;
  quote_valid_till: string | null;
  notes: string | null;
  internal_notes: string | null;
  external_notes: string | null;
  pickup_instructions: string | null;
  dropoff_instructions: string | null;
  tax_percent: number | null;
  tax_amount_cents: number | null;
  is_tax_overridden: number | null;
  contract_revenue_cents: number | null;
  po_number: string | null;
  created_by_user_uuid: string | null;
};
type OldLineItemRow = {
  header: string | null;
  quantity: number | null;
  value_cents: number | null;
  currency: string | null;
};
type AddressUuidRow = { address_uuid: string | null; venue_uuid: string | null };

export async function updateQuoteEvent(
  eventId: string,
  state: CreateQuoteState,
  supabase: SupabaseClient<Database>,
  currentUserUuid?: string | null,
  options: {
    /**
     * The caller is an admin or an accountant, so a date typed on the first installment is written
     * and logged (docs/specs/payment-schedule-admin-accountant-edit.md D1, D3). Without it that
     * date is the database's alone.
     */
    firstDateEditable?: boolean;
  } = {},
): Promise<void> {
  const scheduleError = state.scheduleError ?? validatePaymentSchedule(state.paymentInstallments);
  if (scheduleError) throw new Error(scheduleError);
  // 1. Handle address / venue — see docs/specs/venue-history.md §4.
  //    venueId set ("venue" mode): write venue_uuid only, skip the Addresses
  //    block entirely — the events_sync_address_from_venue trigger sets
  //    address_uuid from it. No venueId + address present ("manual" mode,
  //    i.e. the address was hand-edited): run the same insert-or-update
  //    Addresses logic as before Venues existed, and explicitly detach by
  //    writing venue_uuid = null (this event may currently be linked to a
  //    venue). No venueId + no address ("empty" mode): leave both untouched,
  //    same as today when eventAddressData is absent.
  let addressUuid: string | null = null;
  let venueUuid: string | null | undefined;

  if (state.venueId) {
    venueUuid = state.venueId;
  } else if (state.eventAddressData) {
    venueUuid = null;
    const existingRows = await typedGetAll(
      db
        .selectFrom("Events")
        .select(["address_uuid", "venue_uuid"])
        .where("id", "=", eventId)
        .limit(1)
        .compile(),
      expect<AddressUuidRow>(),
    );
    const existingAddressUuid = existingRows[0]?.address_uuid ?? null;
    // If this event was linked to a Venue, its address_uuid IS that Venue's
    // own private Addresses row (see §1.3's trigger) — shared with every
    // other event still linked to that Venue. Detaching must never mutate it
    // in place; always give a detaching event a brand-new private row instead
    // (docs/specs/venue-history.md §0.1).
    const wasLinkedToVenue = Boolean(existingRows[0]?.venue_uuid);

    if (shouldReuseExistingAddressRow(existingAddressUuid, wasLinkedToVenue)) {
      addressUuid = existingAddressUuid;
      await typedExecute(
        db
          .updateTable("Addresses")
          .set({
            street: state.eventAddressData.street ?? "",
            city: state.eventAddressData.city ?? "",
            state_province: state.eventAddressData.stateProvince ?? "",
            zip_postal: state.eventAddressData.zipPostal || null,
            latitude: state.eventAddressData.lat ?? null,
            longitude: state.eventAddressData.lng ?? null,
            country: state.eventAddressData.country ?? null,
            place_id: state.eventAddressData.placeId ?? null,
          })
          .where("id", "=", existingAddressUuid)
          .compile(),
      );
    } else {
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
  }

  // 2. Fetch old state for change logging (from PowerSync)
  const oldEventRows = await typedGetAll(
    db
      .selectFrom("Events")
      .select([
        "event_name",
        "event_start",
        "event_end",
        "event_status",
        "lost_reason",
        "lost_reason_note",
        "event_type_uuid",
        "contact_uuid",
        "finance_contact_uuid",
        "address_uuid",
        "venue_uuid",
        "sales_office_uuid",
        "terms_and_conditions_uuid",
        "quote_valid_till",
        "notes",
        "internal_notes",
        "external_notes",
        "pickup_instructions",
        "dropoff_instructions",
        "tax_percent",
        "tax_amount_cents",
        "is_tax_overridden",
        "contract_revenue_cents",
        "po_number",
        "created_by_user_uuid",
      ])
      .where("id", "=", eventId)
      .limit(1)
      .compile(),
    expect<OldEventRow>(),
  );
  const oldEvent = oldEventRows[0] ?? null;

  const oldLineItemRows = await typedGetAll(
    db
      .selectFrom("EventLineItems")
      .select(["header", "quantity", "value_cents", "currency"])
      .where("event_uuid", "=", eventId)
      .where("deleted", "=", 0)
      .compile(),
    expect<OldLineItemRow>(),
  );

  const oldLineItems: SimpleLineItem[] = oldLineItemRows.map((r) => ({
    label: r.header ?? "",
    qty: r.quantity ?? 1,
    unitPriceCents: r.value_cents ?? 0,
    lineTotalCents: (r.value_cents ?? 0) * (r.quantity ?? 1),
  }));

  // 3. Update Event
  const { taxAmount } = calculateTotals(state.lineItems, state.taxPercent);
  const effectiveTaxCents = state.taxOverrideCents ?? Math.round(taxAmount);
  const contractRevenueCents =
    state.lineItems.reduce((sum, li) => sum + li.lineTotalCents, 0) + effectiveTaxCents;

  const updates: Record<string, any> = {
    event_name: state.eventName,
    event_start: state.eventStart || null,
    event_end: state.eventEnd || null,
    event_status: state.status || "draft",
    ...normalizeLostFields(state),
    event_type_uuid: state.eventTypeId || null,
    quote_valid_till: state.quoteValidTill || null,
    contract_revenue_cents: contractRevenueCents,
    tax_percent: state.taxPercent,
    tax_amount_cents: effectiveTaxCents,
    is_tax_overridden: taxOverrideFlag(state.taxOverrideCents),
    notes: state.clientFacingNotes || null,
    internal_notes: state.internalNotes || null,
    external_notes: state.clientFacingNotes || null,
    pickup_instructions: state.pickupInstructions || null,
    dropoff_instructions: state.dropoffInstructions || null,
    created_by_user_uuid: state.ownerUserUuid ?? currentUserUuid ?? null,
    contact_uuid: state.contactId || null,
    finance_contact_uuid: state.financeContactId || null,
    sales_office_uuid: state.salesOfficeId || null,
    terms_and_conditions_uuid: state.termsDocumentId || null,
  };

  if (venueUuid !== undefined) {
    // "venue" mode: venueUuid is the picked id, address_uuid is left alone —
    // the trigger sets it from the venue. "manual" mode: venueUuid is
    // explicitly null (detach), addressUuid is this event's own row.
    updates.venue_uuid = venueUuid;
  }
  if (addressUuid) {
    updates.address_uuid = addressUuid;
  }

  await typedExecute(db.updateTable("Events").set(updates).where("id", "=", eventId).compile());

  // A new owner's subscription is the server's job, not ours: the same trigger
  // fires on `UPDATE OF created_by_user_uuid`. Subscribing from here raced it
  // and got the whole write discarded — see the note in createQuoteEvent.ts.

  // 4. Log field changes + line item changes in parallel
  if (oldEvent) {
    const newState: Record<string, unknown> = {};
    for (const key of TRACKED_FIELDS) {
      if (key in updates) {
        newState[key] = updates[key] ?? null;
      }
    }

    const newLineItems: SimpleLineItem[] = state.lineItems.map((li) => ({
      label: li.label,
      qty: li.qty,
      unitPriceCents: li.category === "discounts" ? li.lineTotalCents : li.unitPriceCents,
      lineTotalCents: li.lineTotalCents,
    }));

    await Promise.all([
      logEventChanges(
        supabase,
        eventId,
        currentUserUuid ?? null,
        oldEvent as Record<string, unknown>,
        newState,
        "update",
        state.currency,
      ),
      logLineItemChanges(
        supabase,
        eventId,
        currentUserUuid ?? null,
        oldLineItems,
        newLineItems,
        state.currency,
      ),
    ]);
  }

  // 5. Sync line items through the local database, writing only what changed, in one transaction
  //    (docs/specs/quote-detail-04-line-items-local.md). They used to go straight to Supabase, so
  //    another tab saw them only after a round trip, a failed call went unseen, and a Save that
  //    changed nothing still invalidated the signature.
  await syncEventLineItems(eventId, state.lineItems, state.currency);

  // Propagate errors so the editor retains the draft for retry.
  // The Log row exists only for a moved first date; the rest of the schedule is not logged from the
  // edit page (docs/specs/payment-schedule-admin-accountant-edit.md D3, D7, §8).
  await syncPaymentInstallments(eventId, state.paymentInstallments, state.currency, {
    firstDateEditable: !!options.firstDateEditable,
    log: { changedByUserUuid: currentUserUuid ?? null, rows: "first-date" },
  });

  // Everything is saved — now tell finance if this save is what booked the quote.
  if (shouldNotifyFinanceBooked(oldEvent?.event_status, state.status || "draft")) {
    postFinanceBookedNotice(eventId);
  }

  // ...and compare the quote with its QuickBooks invoice, if it has one (docs/specs/qbo-invoice-06a).
  // Fire-and-forget: it waits for the upload by itself, never rejects and shows nothing.
  void requestInvoiceCheck(eventId);
}
