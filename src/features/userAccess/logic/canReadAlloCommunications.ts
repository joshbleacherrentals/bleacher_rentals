import type { WebRole } from "./determineAccess";

/**
 * Roles that can read Allô calls and texts on a contact, and open their recordings and pictures:
 * the roles that can open contacts. The same list is in the AlloCommunications RLS policy
 * (20261207120000) and the br_powersync web sync rules.
 */
export const ALLO_COMMUNICATION_READERS: readonly WebRole[] = [
  "admin",
  "account_manager",
  "viewer",
  "accountant",
];

export function canReadAlloCommunications(roles: WebRole[]): boolean {
  return roles.some((r) => ALLO_COMMUNICATION_READERS.includes(r));
}
