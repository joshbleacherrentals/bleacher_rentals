import { describe, it, expect } from "vitest";
import type { WebRole } from "@/features/userAccess/logic/determineAccess";
import { canEditRoadmapTasks } from "./canEditRoadmapTasks";

describe("canEditRoadmapTasks", () => {
  // Every role that opens the web app files and edits backlog tickets. Deleting is a separate
  // rule (the modal's Delete button is for developers and admins only).
  it.each(["admin", "developer", "account_manager", "maintainer", "viewer", "accountant"] as const)(
    "%s → true",
    (role) => {
      expect(canEditRoadmapTasks([role])).toBe(true);
    },
  );

  it("a driver alone has no web access, so no web edit right → false", () => {
    expect(canEditRoadmapTasks(["driver"])).toBe(false);
  });

  it("no roles (not signed in, or still loading) → false", () => {
    expect(canEditRoadmapTasks([])).toBe(false);
  });

  it("a driver who is also an accountant → true", () => {
    const roles: WebRole[] = ["accountant", "driver"];
    expect(canEditRoadmapTasks(roles)).toBe(true);
  });
});
