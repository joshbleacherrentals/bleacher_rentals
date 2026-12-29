import { getAmRoleForZone } from "./getAmRoleForZone";

export function canEditWorkTracker(params: {
  isAdmin: boolean;
  isAccountManager: boolean;
  isNew: boolean;
  canCreate?: boolean;
  zoneUuid?: string | null;
  leadZoneIds?: string[];
  accountManagerZoneIds?: string[];
  createdByUserId?: string | null;
  userId?: string | null;
}): boolean {
  const {
    isAdmin,
    isAccountManager,
    isNew,
    canCreate = true,
    zoneUuid,
    leadZoneIds = [],
    accountManagerZoneIds = [],
    createdByUserId,
    userId,
  } = params;

  if (isAdmin) return true;

  if (!isAccountManager) {
    return isNew && canCreate;
  }

  if (isNew) return canCreate;

  const role = getAmRoleForZone({ zoneUuid, leadZoneIds, accountManagerZoneIds });

  if (role === "lead") return true;
  if (role === "junior") {
    return !!userId && !!createdByUserId && createdByUserId === userId;
  }

  return false;
}

/**
 * Who may release a work tracker (and take the release back): an administrator, the lead of the
 * bleacher's zone, or the lead of a zone that borrows the bleacher on the tracker's date.
 */
export function canReleaseWorkTracker(params: {
  isAdmin: boolean;
  zoneUuid: string | null | undefined;
  /** Zones that borrow the bleacher through an accepted sub-rental on the tracker's date. */
  borrowingZoneIds?: (string | null)[];
  leadZoneIds: string[];
  accountManagerZoneIds: string[];
}): boolean {
  if (params.isAdmin) return true;

  return [params.zoneUuid, ...(params.borrowingZoneIds ?? [])].some(
    (zoneUuid) =>
      getAmRoleForZone({
        zoneUuid,
        leadZoneIds: params.leadZoneIds,
        accountManagerZoneIds: params.accountManagerZoneIds,
      }) === "lead",
  );
}

/**
 * What a maintainer is shown on a work tracker (docs/specs/repair-work-tracker.md §4.4).
 *
 * A maintainer works with the type Repair / Maintenance only: a new tracker is always of that type
 * (the window fixes it), and an existing one is editable only when it is of that type, whoever made
 * it and whatever its status (D8, D16). A Trip or a Site Visit stays read-only (D12). The database
 * is the real gate; this decides whether the fields and the buttons are shown. A user who is also an
 * administrator or an account manager gets the union with `canEditWorkTracker`.
 */
export function canMaintainerEditWorkTracker(params: {
  isMaintainer: boolean;
  isNew: boolean;
  /** The tracker's type code is `repair_maintenance`. */
  isRepairType: boolean;
}): boolean {
  return params.isMaintainer && (params.isNew || params.isRepairType);
}

/** A maintainer releases a tracker of the type Repair / Maintenance, and no other (D4). */
export function canMaintainerReleaseWorkTracker(params: {
  isMaintainer: boolean;
  isRepairType: boolean;
}): boolean {
  return params.isMaintainer && params.isRepairType;
}
