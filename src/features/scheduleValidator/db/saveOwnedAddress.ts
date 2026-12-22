import { db } from "@/components/providers/SystemProvider";
import { expect, typedExecute, typedGetAll } from "@/lib/powersync/typedQuery";
import { sharedAddressesQuery } from "@/features/workTrackers/db/sharedAddresses";
import { fetchBilledWeekKeys } from "@/features/workTrackers/db/workTrackerBilledWeek";
import { billedWeekKey } from "@/features/workTrackers/logic/workTrackerBilledWeek";

/** An address picked from the Google autocomplete: every part, with its coordinates and place. */
export type PickedAddress = {
  address: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
};

function addressColumns(picked: PickedAddress) {
  return {
    street: picked.address || null,
    city: picked.city || null,
    state_province: picked.state || null,
    zip_postal: picked.postalCode || null,
    country: picked.country || null,
    latitude: picked.lat ?? null,
    longitude: picked.lng ?? null,
    place_id: picked.placeId || null,
  };
}

/** What an address belongs to: a driver's home, or an event's place. */
export type AddressOwner = { table: "Drivers" | "Events"; id: string };

/**
 * The local writes that save an owner's address: the Addresses row it points at is overwritten in
 * place; one with none gets a new row, linked from its `address_uuid`. `newId` is the id a new row
 * would take (passed in so the writes can be checked).
 */
export function ownedAddressWrites(
  owner: AddressOwner,
  addressUuid: string | null,
  picked: PickedAddress,
  newId: string,
) {
  const columns = addressColumns(picked);
  if (addressUuid) {
    return [db.updateTable("Addresses").set(columns).where("id", "=", addressUuid).compile()];
  }
  const insert = db
    .insertInto("Addresses")
    .values({ id: newId, ...columns })
    .compile();
  const link =
    owner.table === "Drivers"
      ? db.updateTable("Drivers").set({ address_uuid: newId }).where("id", "=", owner.id).compile()
      : db.updateTable("Events").set({ address_uuid: newId }).where("id", "=", owner.id).compile();
  return [insert, link];
}

/**
 * Whether the row is the address of a billed week's work tracker and of nothing else. The database
 * refuses that write without an unlock (docs/specs/work-tracker-billed-week-lock.md D18), and only
 * at upload, so it is asked here before anything says "saved". A row an event or an open week uses
 * too is written as usual: the database keeps the billed tracker's own copy (D17).
 */
async function isBilledTrackersOwnAddress(addressUuid: string): Promise<boolean> {
  const trackers = await typedGetAll(
    db
      .selectFrom("WorkTrackers")
      .select(["driver_uuid", "date", "pickup_address_uuid", "dropoff_address_uuid"])
      .where((eb) =>
        eb.or([
          eb("pickup_address_uuid", "=", addressUuid),
          eb("dropoff_address_uuid", "=", addressUuid),
        ]),
      )
      .compile(),
    expect<{
      driver_uuid: string | null;
      date: string | null;
      pickup_address_uuid: string | null;
      dropoff_address_uuid: string | null;
    }>(),
  );
  if (trackers.length === 0) return false;

  const billed = await fetchBilledWeekKeys(
    trackers.map((t) => ({ driverUuid: t.driver_uuid, date: t.date })),
  );
  const isBilled = (driver: string | null, date: string | null) => {
    const key = driver && date ? billedWeekKey(driver, date) : null;
    return key !== null && billed.has(key);
  };
  if (!trackers.every((t) => isBilled(t.driver_uuid, t.date))) return false;

  // Every reference to the row, one line each; what the trackers do not account for is someone else.
  const references = await typedGetAll(
    sharedAddressesQuery([addressUuid], ""),
    expect<{ id: string | null }>(),
  );
  const byTrackers = trackers.reduce(
    (count, t) =>
      count +
      Number(t.pickup_address_uuid === addressUuid) +
      Number(t.dropoff_address_uuid === addressUuid),
    0,
  );
  return references.length <= byTrackers;
}

/** Saves an owner's address to the local database; PowerSync uploads it. */
export async function saveOwnedAddress(
  owner: AddressOwner,
  addressUuid: string | null,
  picked: PickedAddress,
): Promise<void> {
  if (addressUuid && (await isBilledTrackersOwnAddress(addressUuid))) {
    throw new Error(
      "This is the address of a work tracker whose week has a QuickBooks bill, so it is locked.",
    );
  }
  for (const write of ownedAddressWrites(owner, addressUuid, picked, crypto.randomUUID())) {
    await typedExecute(write);
  }
}
