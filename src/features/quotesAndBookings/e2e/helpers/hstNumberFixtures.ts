import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role fixtures for the HST number specs (docs/specs/sales-office-hst-number.md §7). They
 * run in the Node side of the test and write the seeded database directly: a test QuickBooks
 * connection with a currency, a test sales office on it (with or without an HST number), and the
 * venue address and sales office of a quote made by `createQuote`.
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (loaded from .env.local by the
 * `test:e2e` script). Written, not run locally (standing instruction: no Playwright runs here).
 */

function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("e2e helper needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/** The phone every test office has, so a spec can check the HST line against it. */
export const HST_OFFICE_PHONE = "(519) 555-0142";

export type HstOffice = { officeId: string; connectionId: string; name: string };

/**
 * A QuickBooks connection in the given currency and a sales office on it. The office's currency is
 * the connection's, which is what decides whether its quotes are in CAD.
 */
export async function createHstOffice(options: {
  currency: "CAD" | "USD";
  hstNumber: string | null;
}): Promise<HstOffice> {
  const db = admin();
  const tag = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

  const { data: connection, error: connectionError } = await db
    .from("QboConnections")
    .insert({
      display_name: `E2E HST connection ${tag}`,
      encrypted_token_value: "__pending__",
      currency: options.currency,
    })
    .select("id")
    .single();
  if (connectionError || !connection) {
    throw new Error(`createHstOffice: connection insert failed: ${connectionError?.message}`);
  }

  const name = `E2E HST office ${tag}`;
  const { data: office, error: officeError } = await db
    .from("SalesOffices")
    .insert({
      name,
      quickbook_uuid: connection.id,
      phone: HST_OFFICE_PHONE,
      hst_number: options.hstNumber,
      deleted: false,
    })
    .select("id")
    .single();
  if (officeError || !office) {
    throw new Error(`createHstOffice: office insert failed: ${officeError?.message}`);
  }

  return { officeId: office.id as string, connectionId: connection.id as string, name };
}

/** Moves a quote to a sales office, so the quote takes the office's currency and HST number. */
export async function moveQuoteToOffice(eventId: string, officeId: string): Promise<void> {
  const { error } = await admin()
    .from("Events")
    .update({ sales_office_uuid: officeId })
    .eq("id", eventId);
  if (error) throw new Error(`moveQuoteToOffice failed: ${error.message}`);
}

/** Gives a quote a venue address in the given state or province, written as typed ("ON", "FL"). */
export async function setQuoteVenue(eventId: string, stateProvince: string): Promise<string> {
  const db = admin();
  const { data: address, error } = await db
    .from("Addresses")
    .insert({
      street: "1 Test Street",
      city: "Testville",
      state_province: stateProvince,
      zip_postal: "A1A 1A1",
    })
    .select("id")
    .single();
  if (error || !address) throw new Error(`setQuoteVenue: address insert failed: ${error?.message}`);

  const { error: updateError } = await db
    .from("Events")
    .update({ address_uuid: address.id })
    .eq("id", eventId);
  if (updateError) throw new Error(`setQuoteVenue: event update failed: ${updateError.message}`);
  return address.id as string;
}

/** Sets or clears (null) an office's HST number, as the office form would. */
export async function setOfficeHst(officeId: string, hstNumber: string | null): Promise<void> {
  const { error } = await admin()
    .from("SalesOffices")
    .update({ hst_number: hstNumber })
    .eq("id", officeId);
  if (error) throw new Error(`setOfficeHst failed: ${error.message}`);
}

/** The office's HST number as stored right now. */
export async function officeHst(officeId: string): Promise<string | null> {
  const { data, error } = await admin()
    .from("SalesOffices")
    .select("hst_number")
    .eq("id", officeId)
    .single();
  if (error || !data) throw new Error(`officeHst failed: ${error?.message}`);
  return (data.hst_number as string | null) ?? null;
}

/**
 * Removes the test offices, their connections and the venue addresses. The quotes that point at an
 * office must be removed first (`cleanupQuote`): an event holds a foreign key to its office.
 */
export async function cleanupHstOffices(
  offices: HstOffice[],
  addressIds: string[] = [],
): Promise<void> {
  const db = admin();
  if (offices.length > 0) {
    await db
      .from("SalesOffices")
      .delete()
      .in(
        "id",
        offices.map((o) => o.officeId),
      );
    await db
      .from("QboConnections")
      .delete()
      .in(
        "id",
        offices.map((o) => o.connectionId),
      );
  }
  if (addressIds.length > 0) await db.from("Addresses").delete().in("id", addressIds);
}
