import type { Bleacher } from "../types";

export const DELETED_ROW_MESSAGE = "This bleacher is deleted. Its row is read-only.";

/**
 * A deleted bleacher is on the grid only to be looked at ("Show deleted bleachers"): nothing is
 * added to its row or moved onto it.
 */
export function isReadOnlyRow(bleacher: Pick<Bleacher, "isDeleted"> | null | undefined): boolean {
  return bleacher?.isDeleted === true;
}
