import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cleanupBookings } from "../../../accountantCollections/e2e/helpers/collectionsFixtures";

/**
 * Service-role helper for the ROI e2e specs (docs/specs/accountant-roi-05-tab.md §4). It runs in the
 * Node side of the test and writes the seeded database directly: bleachers, a booked event with its
 * lines and the day it starts (no payment: the tab does not read payments, spec 08), completed work
 * trackers and repairs, each on the day the scenario says. Needs
 * NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (loaded from .env.local by `test:e2e`).
 *
 * The table lists every live bleacher, so a scenario finds its own row by the number of a bleacher
 * it made (`data-bleacher-number`), and gives that bleacher a day of its own in a year far from any
 * seeded data (2031 for the accountant run, 2032 for the admin run), so its numbers come from the
 * rows written here only. `cleanup` removes what the fixture made.
 *
 * Money is in cents. A bleacher made here has no GPS device unless asked, so GPS adds nothing.
 */

function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("e2e helper needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export type RoiBleacher = { id: string; number: number };

/** The day after a `YYYY-MM-DD` day. */
const nextDay = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The provinces of Canada, as `Addresses.state_province` writes them. */
const CANADIAN_PROVINCES = [
  "AB",
  "BC",
  "MB",
  "NB",
  "NL",
  "NS",
  "NT",
  "NU",
  "ON",
  "PE",
  "QC",
  "SK",
  "YT",
];

export function createRoiFixtures() {
  // Made on first use, so listing the tests needs no database key.
  let client: SupabaseClient | null = null;
  const db = () => (client ??= admin());
  const bleacherIds: string[] = [];
  const eventIds: string[] = [];
  const addressIds: string[] = [];
  const trackerIds: string[] = [];
  const repairIds: string[] = [];
  // The e2e driver may be paid in CAD; the scenarios count in USD, so it is switched for the run.
  let driverRestore: { id: string; currency: string } | null = null;

  /** The first bleacher type that is not deleted: the lines of a booking and its bleachers share it. */
  async function bleacherTypeId(): Promise<string> {
    const { data, error } = await db()
      .from("BleacherTypes")
      .select("id")
      .eq("deleted", false)
      .order("created_at", { ascending: true })
      .limit(1);
    if (error || !data?.[0]) throw new Error(`roi fixture: no bleacher type: ${error?.message}`);
    return data[0].id as string;
  }

  /**
   * A bleacher with a number of its own (a smallint, in a range clear of the real fleet and of the
   * other fixtures). `gps` gives it a Linxup device; `deleted` makes it a deleted one.
   */
  async function bleacher(
    options: { typeId?: string; gps?: boolean; deleted?: boolean } = {},
  ): Promise<RoiBleacher> {
    const number = 20_000 + Math.floor(Math.random() * 6_000);
    const { data, error } = await db()
      .from("Bleachers")
      .insert({
        bleacher_number: number,
        bleacher_rows: 5,
        bleacher_seats: 50,
        bleacher_type_uuid: options.typeId ?? (await bleacherTypeId()),
        linxup_device_id: options.gps ? `E2E-GPS-${number}` : null,
        deleted: options.deleted ?? false,
      })
      .select("id, bleacher_number")
      .single();
    if (error || !data) throw new Error(`roi fixture: bleacher insert failed: ${error?.message}`);
    bleacherIds.push(data.id as string);
    return { id: data.id as string, number: data.bleacher_number as number };
  }

  /** A sales office whose address is in Canada, so that its events are in CAD. */
  async function canadianOfficeId(): Promise<string> {
    const { data: offices, error } = await db().from("SalesOffices").select("id, address_uuid");
    if (error || !offices) throw new Error(`roi fixture: offices failed: ${error?.message}`);
    const addressIds = offices.map((o) => o.address_uuid as string | null).filter(Boolean);
    const { data: addresses } = await db()
      .from("Addresses")
      .select("id, state_province")
      .in("id", addressIds as string[]);
    const canadian = new Set(
      (addresses ?? [])
        .filter((a) => CANADIAN_PROVINCES.includes(String(a.state_province).toUpperCase()))
        .map((a) => a.id as string),
    );
    const office = offices.find((o) => canadian.has(o.address_uuid as string));
    if (!office) throw new Error("roi fixture: no sales office with a Canadian address");
    return office.id as string;
  }

  /** An address in `province` (as `Addresses.state_province` writes it), for an event with no office. */
  async function address(province: string): Promise<string> {
    const { data, error } = await db()
      .from("Addresses")
      .insert({
        street: "1 E2E Street",
        city: "Toronto",
        state_province: province,
        country: "CA",
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`roi fixture: address insert failed: ${error?.message}`);
    addressIds.push(data.id as string);
    return data.id as string;
  }

  /**
   * A booked event with no tax, starting on `startDay` (the day it earns on; 2031-12-01 when not
   * given). `lines` are bleacher lines (`typeId`, `quantity`, `valueCents`); `discountCents` is one
   * discount line of that size (a positive number is written negative); `bleachers` are assigned to
   * it. No payment is written: the tab does not read payments (docs/specs/accountant-roi-08-revenue-by-event-start.md).
   * `currency` CAD puts the event in a Canadian office and writes its lines in CAD; with `noOffice`
   * it has no sales office, and `addressProvince` gives it an address in that province, which is
   * what decides its currency then (D48). `contractCents` writes the contract amount, which only an
   * event with no lines at all (`lines: []`, no discount) is worked out from
   * (docs/specs/accountant-roi-06-events-without-lines.md); an event with lines leaves it empty.
   */
  async function booking(options: {
    name: string;
    lines: { typeId: string; quantity: number; valueCents: number }[];
    discountCents?: number;
    bleachers: RoiBleacher[];
    startDay?: string;
    currency?: "USD" | "CAD";
    noOffice?: boolean;
    addressProvince?: string;
    contractCents?: number;
  }): Promise<{ eventId: string }> {
    const currency = options.currency ?? "USD";
    const startDay = options.startDay ?? "2031-12-01";
    const { data: event, error } = await db()
      .from("Events")
      .insert({
        event_name: options.name,
        event_start: startDay,
        event_end: nextDay(startDay),
        lenient: false,
        must_be_clean: false,
        event_status: "booked",
        booked_at: new Date().toISOString(),
        invoice_number: 900_000_000 + Math.floor(Math.random() * 90_000_000),
        tax_percent: 0,
        tax_amount_cents: 0,
        sales_office_uuid:
          currency === "CAD" && !options.noOffice ? await canadianOfficeId() : null,
        address_uuid: options.addressProvince ? await address(options.addressProvince) : null,
        ...(options.contractCents === undefined
          ? {}
          : { contract_revenue_cents: options.contractCents }),
      })
      .select("id")
      .single();
    if (error || !event) throw new Error(`roi fixture: event insert failed: ${error?.message}`);
    const eventId = event.id as string;
    eventIds.push(eventId);

    const lineRows: Record<string, unknown>[] = options.lines.map((line) => ({
      event_uuid: eventId,
      header: "Bleacher Rental",
      description: "E2E bleacher line",
      bleacher_type_uuid: line.typeId,
      quantity: line.quantity,
      value_cents: line.valueCents,
      currency,
      is_template: false,
      deleted: false,
    }));
    if (options.discountCents) {
      lineRows.push({
        event_uuid: eventId,
        header: "Discount",
        description: "E2E discount",
        bleacher_type_uuid: null,
        quantity: 1,
        value_cents: -Math.abs(options.discountCents),
        currency,
        is_template: false,
        deleted: false,
      });
    }
    if (lineRows.length > 0) {
      const { error: lineError } = await db().from("EventLineItems").insert(lineRows);
      if (lineError) throw new Error(`roi fixture: lines failed: ${lineError.message}`);
    }

    if (options.bleachers.length > 0) {
      const { error: linkError } = await db()
        .from("BleacherEvents")
        .insert(options.bleachers.map((b) => ({ bleacher_uuid: b.id, event_uuid: eventId })));
      if (linkError) throw new Error(`roi fixture: bleacher link failed: ${linkError.message}`);
    }

    return { eventId };
  }

  /** The driver of the e2e user, paid in USD for the run (the old currency is put back by `cleanup`). */
  async function usdDriverId(): Promise<string> {
    const email = process.env.E2E_DRIVER_EMAIL;
    if (!email) throw new Error("roi fixture: missing E2E_DRIVER_EMAIL");
    const { data: user, error: userError } = await db()
      .from("Users")
      .select("id")
      .eq("email", email)
      .single();
    if (userError || !user)
      throw new Error(`roi fixture: driver user failed: ${userError?.message}`);
    const { data: driver, error } = await db()
      .from("Drivers")
      .select("id, pay_currency")
      .eq("user_uuid", user.id)
      .single();
    if (error || !driver) throw new Error(`roi fixture: driver failed: ${error?.message}`);
    if (driver.pay_currency !== "USD" && !driverRestore) {
      driverRestore = { id: driver.id as string, currency: driver.pay_currency as string };
      const { error: updateError } = await db()
        .from("Drivers")
        .update({ pay_currency: "USD" })
        .eq("id", driver.id);
      if (updateError)
        throw new Error(`roi fixture: driver currency failed: ${updateError.message}`);
    }
    return driver.id as string;
  }

  /**
   * A completed work tracker of `payCents` on `day`, planned and driven on `bleacher`. A tracker
   * makes a work tracker group for its driver's week, so each scenario uses a week of its own.
   */
  async function completedTracker(options: {
    bleacher: RoiBleacher;
    day: string;
    payCents: number;
  }) {
    const { data, error } = await db()
      .from("WorkTrackers")
      .insert({
        bleacher_uuid: options.bleacher.id,
        actual_bleacher_uuid: options.bleacher.id,
        driver_uuid: await usdDriverId(),
        date: options.day,
        status: "completed",
        pay_cents: options.payCents,
        notes: "e2e roi tracker",
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`roi fixture: tracker insert failed: ${error?.message}`);
    trackerIds.push(data.id as string);
  }

  /** A repair that started on `day`, with one service of `labor_cents` on `bleacher`, in USD. */
  async function repair(options: { bleacher: RoiBleacher; day: string; laborCents: number }) {
    const { data, error } = await db()
      .from("MaintenanceEvents")
      .insert({
        event_name: "Maintenance / Repair",
        event_start: options.day,
        event_end: options.day,
        status: "completed",
        currency: "USD",
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`roi fixture: repair insert failed: ${error?.message}`);
    const repairId = data.id as string;
    repairIds.push(repairId);

    const junction = await db()
      .from("BleacherMaintEvents")
      .insert({ maintenance_event_uuid: repairId, bleacher_uuid: options.bleacher.id });
    if (junction.error) throw new Error(`roi fixture: junction failed: ${junction.error.message}`);

    const service = await db().from("MaintenanceLineItems").insert({
      maintenance_event_uuid: repairId,
      bleacher_uuid: options.bleacher.id,
      severity: "minor",
      labor_cents: options.laborCents,
      parts_cents: 0,
      tax_cents: 0,
      freight_cents: 0,
      credit_card_fee_cents: 0,
      deleted: false,
    });
    if (service.error) throw new Error(`roi fixture: service failed: ${service.error.message}`);
  }

  /** Removes everything the fixture made, and puts the e2e driver's pay currency back. */
  async function cleanup() {
    if (trackerIds.length > 0) await db().from("WorkTrackers").delete().in("id", trackerIds);
    if (repairIds.length > 0) {
      await db().from("MaintenanceLineItems").delete().in("maintenance_event_uuid", repairIds);
      await db().from("BleacherMaintEvents").delete().in("maintenance_event_uuid", repairIds);
      await db().from("MaintenanceEvents").delete().in("id", repairIds);
    }
    if (eventIds.length > 0) {
      await db().from("BleacherEvents").delete().in("event_uuid", eventIds);
      await cleanupBookings(eventIds);
    }
    if (addressIds.length > 0) await db().from("Addresses").delete().in("id", addressIds);
    if (bleacherIds.length > 0) await db().from("Bleachers").delete().in("id", bleacherIds);
    if (driverRestore) {
      await db()
        .from("Drivers")
        .update({ pay_currency: driverRestore.currency })
        .eq("id", driverRestore.id);
      driverRestore = null;
    }
  }

  return { bleacherTypeId, bleacher, booking, completedTracker, repair, cleanup };
}

export type RoiFixtures = ReturnType<typeof createRoiFixtures>;
