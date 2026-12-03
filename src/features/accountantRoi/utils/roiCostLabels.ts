import type { RoiRepairRow } from "./repairCosts";
import type { RoiTrackerRow } from "./trackerCosts";

/**
 * The short description of each cost in the Costs modal: a work tracker is its driver's name, a
 * repair is "name · vendor" (D38). docs/specs/accountant-roi-07-breakdown.md §2.1 and §2.4.
 *
 * Keyed by the id of the tracker or of the repair, the `sourceId` of a cost. A missing name never
 * leaves a blank: a driver with no name, or with no `Users` row, is "Unknown driver", and a repair with
 * no name is "Repair". Pure: no I/O, no mutation of the caller's rows.
 */

export type RoiDriverNameRow = { id: string; first_name: string | null; last_name: string | null };
export type RoiVendorRow = { id: string; display_name: string | null };

export const UNKNOWN_DRIVER = "Unknown driver";
export const UNNAMED_REPAIR = "Repair";

const text = (value: string | null) => value?.trim() ?? "";

export function roiCostLabels(input: {
  trackers: readonly RoiTrackerRow[];
  drivers: readonly RoiDriverNameRow[];
  repairs: readonly RoiRepairRow[];
  vendors: readonly RoiVendorRow[];
}): Map<string, string> {
  // Only a driver or a vendor that has a name is kept, so a lookup that misses falls back below.
  const driverNames = new Map<string, string>();
  for (const driver of input.drivers) {
    const name = [text(driver.first_name), text(driver.last_name)].filter(Boolean).join(" ");
    if (name) driverNames.set(driver.id, name);
  }
  const vendorNames = new Map<string, string>();
  for (const vendor of input.vendors) {
    const name = text(vendor.display_name);
    if (name) vendorNames.set(vendor.id, name);
  }

  const labels = new Map<string, string>();
  for (const tracker of input.trackers) {
    const name = tracker.driver_uuid ? driverNames.get(tracker.driver_uuid) : undefined;
    labels.set(tracker.id, name ?? UNKNOWN_DRIVER);
  }
  for (const repair of input.repairs) {
    const name = text(repair.event_name) || UNNAMED_REPAIR;
    const vendor = repair.vendor_uuid ? vendorNames.get(repair.vendor_uuid) : undefined;
    labels.set(repair.id, vendor ? `${name} · ${vendor}` : name);
  }
  return labels;
}
