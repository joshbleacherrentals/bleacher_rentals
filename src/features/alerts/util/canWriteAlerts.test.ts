import { describe, expect, it } from "vitest";
import { canWriteAlerts } from "./canWriteAlerts";

// docs/specs/repair-work-tracker.md §4.7 (D17): the database lets only an administrator and an
// account manager write alerts, so a save by anyone else must not start the alert cascade.
describe("canWriteAlerts", () => {
  it("is true for an administrator", () => {
    expect(canWriteAlerts({ isAdmin: true, isAccountManager: false })).toBe(true);
  });

  it("is true for an account manager", () => {
    expect(canWriteAlerts({ isAdmin: false, isAccountManager: true })).toBe(true);
  });

  it("is false for a user with neither role, such as a maintainer", () => {
    expect(canWriteAlerts({ isAdmin: false, isAccountManager: false })).toBe(false);
  });
});
