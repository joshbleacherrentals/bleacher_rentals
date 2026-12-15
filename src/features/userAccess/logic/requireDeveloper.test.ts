import { beforeEach, describe, expect, it, vi } from "vitest";

// The server guard for pages that only a developer may open: signed in, account active, and the
// developer role among the web roles. Admin alone is not enough.

const auth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));

const resolveUserAccessForRequest = vi.fn();
vi.mock("./resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (...args: unknown[]) => resolveUserAccessForRequest(...args),
}));

import { requireDeveloper } from "./requireDeveloper";

const refusalStatus = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (thrown) {
    expect(thrown).toBeInstanceOf(Response);
    return (thrown as Response).status;
  }
  return null;
};

describe("requireDeveloper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ userId: "clerk_dev" });
    resolveUserAccessForRequest.mockResolvedValue({ status: "active", roles: ["developer"] });
  });

  it("returns the Clerk user id for an active developer", async () => {
    expect(await requireDeveloper()).toBe("clerk_dev");
    expect(resolveUserAccessForRequest).toHaveBeenCalledWith("clerk_dev");
  });

  it("returns the id for a developer who has other roles too", async () => {
    resolveUserAccessForRequest.mockResolvedValue({
      status: "active",
      roles: ["admin", "developer"],
    });

    expect(await requireDeveloper()).toBe("clerk_dev");
  });

  it("throws 401 without a session and reads no roles", async () => {
    auth.mockResolvedValue({ userId: null });

    expect(await refusalStatus(requireDeveloper())).toBe(401);
    expect(resolveUserAccessForRequest).not.toHaveBeenCalled();
  });

  it.each(["admin", "accountant", "account_manager", "viewer", "maintainer"])(
    "throws 403 for an active %s who is not a developer",
    async (role) => {
      resolveUserAccessForRequest.mockResolvedValue({ status: "active", roles: [role] });

      expect(await refusalStatus(requireDeveloper())).toBe(403);
    },
  );

  it("throws 403 for a developer whose account is not active", async () => {
    resolveUserAccessForRequest.mockResolvedValue({ status: "inactive", roles: ["developer"] });

    expect(await refusalStatus(requireDeveloper())).toBe(403);
  });
});
