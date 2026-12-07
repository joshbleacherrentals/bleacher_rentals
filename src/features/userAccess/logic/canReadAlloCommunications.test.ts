import { describe, expect, it } from "vitest";
import { canReadAlloCommunications } from "./canReadAlloCommunications";

describe("canReadAlloCommunications", () => {
  it.each(["admin", "account_manager", "viewer", "accountant"] as const)("allows %s", (role) =>
    expect(canReadAlloCommunications([role])).toBe(true),
  );

  it.each(["developer", "maintainer", "driver"] as const)("denies %s alone", (role) =>
    expect(canReadAlloCommunications([role])).toBe(false),
  );

  it("allows a developer who is also an admin", () =>
    expect(canReadAlloCommunications(["developer", "admin"])).toBe(true));
});
