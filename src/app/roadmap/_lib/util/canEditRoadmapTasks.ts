import type { WebRole } from "@/features/userAccess/logic/determineAccess";

/**
 * Every web role may file and edit backlog tickets. A driver files from the mobile app and has no
 * web access, so "driver" is not here. Deleting a ticket is a separate rule, not this one: the
 * ticket modal shows Delete to developers and admins only.
 */
const BACKLOG_EDIT_ROLES: readonly WebRole[] = [
  "admin",
  "developer",
  "account_manager",
  "maintainer",
  "viewer",
  "accountant",
];

export function canEditRoadmapTasks(roles: readonly WebRole[]): boolean {
  return roles.some((role) => BACKLOG_EDIT_ROLES.includes(role));
}
