import { describe, expect, it } from "vitest";
import {
  computerOf,
  computerSteps,
  mayAskQuietly,
  popUpReminder,
  unblockSteps,
} from "./popUpSetup";

const CHROME_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const EDGE_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";

describe("popUpReminder", () => {
  const base = {
    permission: "granted" as NotificationPermission,
    popUps: true,
    popUpsSeen: false,
    remindedLaterOn: null,
    today: "2026-12-22",
  };

  it("stays until the person has seen a pop-up", () => {
    expect(popUpReminder({ ...base, permission: "default" })).toBe("allow");
    expect(popUpReminder({ ...base, permission: "denied" })).toBe("blocked");
    expect(popUpReminder(base)).toBe("test");
    expect(popUpReminder({ ...base, popUpsSeen: true })).toBeNull();
  });

  it("comes back when the browser stops allowing them", () => {
    expect(popUpReminder({ ...base, popUpsSeen: true, permission: "denied" })).toBe("blocked");
  });

  it("is put off for one day only", () => {
    const later = { ...base, remindedLaterOn: "2026-12-22" };
    expect(popUpReminder(later)).toBeNull();
    expect(popUpReminder({ ...later, today: "2026-12-23" })).toBe("test");
  });

  it("leaves someone alone who turned pop-ups off with the bell", () => {
    expect(popUpReminder({ ...base, popUps: false })).toBeNull();
  });
});

describe("computerOf", () => {
  it("tells the browser and the system apart", () => {
    expect(computerOf(CHROME_MAC)).toEqual({ browser: "Google Chrome", system: "mac" });
    expect(computerOf(EDGE_WINDOWS)).toEqual({ browser: "Microsoft Edge", system: "windows" });
    expect(computerOf(SAFARI)).toEqual({ browser: "Safari", system: "mac" });
  });

  it("does not call every other browser Chrome", () => {
    expect(computerOf(`${CHROME_MAC} OPR/127.0.0.0`)?.browser).toBe("Opera");
    expect(computerOf("Mozilla/5.0 (X11; Linux x86_64) Something/1.0")).toEqual({
      browser: "your browser",
      system: "other",
    });
  });

  it("is null on a phone or a tablet", () => {
    expect(computerOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile")).toBeNull();
    expect(computerOf(SAFARI, 5)).toBeNull();
  });
});

describe("the instructions", () => {
  it("name the browser the person uses", () => {
    expect(computerSteps(computerOf(EDGE_WINDOWS)!).steps.join(" ")).toContain("Microsoft Edge");
    expect(computerSteps(computerOf(CHROME_MAC)!).steps.join(" ")).toContain("Google Chrome");
    expect(unblockSteps(computerOf(SAFARI)!)[0]).toContain("Safari");
  });

  it("fit Brave and Arc, which say they are Chrome", () => {
    expect(computerSteps(computerOf(CHROME_MAC)!).steps.join(" ")).toContain(
      "or the browser you are using",
    );
  });

  it("have the names of Windows 10 too", () => {
    const steps = computerSteps(computerOf(EDGE_WINDOWS)!).steps.join(" ");
    expect(steps).toContain("Notifications & actions");
    expect(steps).toContain("Focus assist");
  });

  it("mention the small bell only where a browser has one", () => {
    expect(mayAskQuietly(computerOf(EDGE_WINDOWS)!)).toBe(true);
    expect(mayAskQuietly(computerOf(SAFARI)!)).toBe(false);
  });
});
