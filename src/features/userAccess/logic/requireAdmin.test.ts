import { beforeEach, describe, expect, it, vi } from "vitest";

// The server guard for admin-only API routes: signed in, account active, and an administrator.

const auth = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: () => auth() }));

const resolveUserAccessForRequest = vi.fn();
vi.mock("./resolveUserAccessForRequest", () => ({
  resolveUserAccessForRequest: (...args: unknown[]) => resolveUserAccessForRequest(...args),
}));

import { requireAdmin } from "./requireAdmin";

const refusalStatus = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (thrown) {
    expect(thrown).toBeInstanceOf(Response);
    return (thrown as Response).status;
  }
  return null;
};

describe("requireAdmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.mockResolvedValue({ userId: "clerk_admin" });
    resolveUserAccessForRequest.mockResolvedValue({ status: "active", roles: ["admin"] });
  });

  it("returns the Clerk user id for an active admin", async () => {
    expect(await requireAdmin()).toBe("clerk_admin");
    expect(resolveUserAccessForRequest).toHaveBeenCalledWith("clerk_admin");
  });

  it("throws 401 without a session and reads no roles", async () => {
    auth.mockResolvedValue({ userId: null });

    expect(await refusalStatus(requireAdmin())).toBe(401);
    expect(resolveUserAccessForRequest).not.toHaveBeenCalled();
  });

  it.each(["account_manager", "accountant", "developer", "viewer", "maintainer"])(
    "throws 403 for an active %s who is not an admin",
    async (role) => {
      resolveUserAccessForRequest.mockResolvedValue({ status: "active", roles: [role] });

      expect(await refusalStatus(requireAdmin())).toBe(403);
    },
  );

  it("throws 403 for an admin whose account is deactivated", async () => {
    resolveUserAccessForRequest.mockResolvedValue({
      status: "blocked",
      reason: "account-deactivated",
    });

    expect(await refusalStatus(requireAdmin())).toBe(403);
  });
});
