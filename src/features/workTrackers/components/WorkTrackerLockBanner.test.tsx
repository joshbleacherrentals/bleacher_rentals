import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { WorkTrackerLockBanner } from "./WorkTrackerLockBanner";

describe("WorkTrackerLockBanner", () => {
  it("tells everyone but an administrator that the tracker is locked, with no unlock button", () => {
    const html = renderToString(
      <WorkTrackerLockBanner state="locked" reason={null} onUnlockClick={() => {}} />,
    );
    expect(html).toContain("This week has a QuickBooks bill, so this work tracker is locked.");
    expect(html).not.toContain("Unlock to edit");
  });

  it("gives an administrator the Unlock to edit button", () => {
    const html = renderToString(
      <WorkTrackerLockBanner state="unlockable" reason={null} onUnlockClick={() => {}} />,
    );
    expect(html).toContain("This week has a QuickBooks bill, so this work tracker is locked.");
    expect(html).toContain("Unlock to edit");
  });

  it("says who unlocked it, for one Save, and why", () => {
    const html = renderToString(
      <WorkTrackerLockBanner state="open" reason="Pay was wrong" onUnlockClick={() => {}} />,
    );
    expect(html).toContain("Unlocked by you for one Save.");
    expect(html).toContain("Pay was wrong");
    expect(html).not.toContain("Unlock to edit");
  });
});
