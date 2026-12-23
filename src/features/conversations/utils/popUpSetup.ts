import { parseUserAgent } from "@/lib/perf/eventContext";

// Getting pop-ups to work takes two permissions: the browser's, which the page can read, and the
// computer's, which it cannot. So the setup ends with a test, and the person says whether they saw it
// (docs/specs/conversations-01-internal-chat.md §16).

export type PopUpReminder = "allow" | "blocked" | "test";

/** What the bar under the header asks for, or null when it has nothing to say. */
export function popUpReminder({
  permission,
  popUps,
  popUpsSeen,
  remindedLaterOn,
  today,
}: {
  permission: NotificationPermission;
  /** Off when they turned pop-ups off themselves, with the bell. */
  popUps: boolean;
  popUpsSeen: boolean;
  remindedLaterOn: string | null;
  today: string;
}): PopUpReminder | null {
  if (!popUps || remindedLaterOn === today) return null;
  if (permission === "default") return "allow";
  if (permission === "denied") return "blocked";
  return popUpsSeen ? null : "test";
}

export type Computer = {
  browser: "Google Chrome" | "Microsoft Edge" | "Opera" | "Firefox" | "Safari" | "your browser";
  system: "mac" | "windows" | "other";
};

const BROWSERS: Record<string, Computer["browser"]> = {
  chrome: "Google Chrome",
  edge: "Microsoft Edge",
  opera: "Opera",
  firefox: "Firefox",
  safari: "Safari",
};

/** Null on a phone or a tablet: Dash has no pop-ups there. */
export function computerOf(userAgent: string, touchPoints = 0): Computer | null {
  const { browser, os, deviceClass } = parseUserAgent(userAgent, touchPoints);
  if (deviceClass !== "desktop") return null;
  return {
    browser: BROWSERS[browser.split(" ")[0]] ?? "your browser",
    system: os === "macos" ? "mac" : os === "windows" ? "windows" : "other",
  };
}

/** What to look for in the computer's own list. Brave, Arc and Vivaldi tell a website they are Chrome. */
const nameInList = ({ browser }: Computer) =>
  browser === "Google Chrome" ? "Google Chrome (or the browser you are using)" : browser;

/** Browsers built on Chrome may ask quietly: only a small bell in the address bar. */
export const mayAskQuietly = ({ browser }: Computer) =>
  browser !== "Firefox" && browser !== "Safari";

/** How to undo a "Block" in the browser. */
export function unblockSteps({ browser }: Computer): string[] {
  if (browser === "Safari") {
    return [
      "In the menu bar, click Safari, then Settings.",
      "Open Websites, then Notifications.",
      "Next to this site, choose Allow.",
    ];
  }
  if (browser === "Firefox") {
    return [
      "Click the icon to the left of the address, at the top of the window.",
      "Next to Send Notifications, remove Blocked.",
      "Reload this page and click Allow notifications.",
    ];
  }
  return [
    "Click the icon to the left of the address, at the top of the window.",
    "Turn on Notifications. If it is not there, open Site settings and set Notifications to Allow.",
    "Reload this page if it asks you to.",
  ];
}

/** How to let the browser show pop-ups on this computer, and the link that opens that page. */
export function computerSteps(computer: Computer): {
  steps: string[];
  settings: { label: string; href: string } | null;
} {
  const { system } = computer;
  const browser = nameInList(computer);
  if (system === "mac") {
    return {
      steps: [
        "Open System Settings, then Notifications.",
        `Click ${browser} and turn on Allow notifications. If it is listed more than once, do this for each.`,
        "Choose Persistent (or Alerts) if you want a notification to stay until you close it.",
        "Turn off Do Not Disturb, or any other Focus, while you work.",
      ],
      settings: {
        label: "Open System Settings",
        href: "x-apple.systempreferences:com.apple.Notifications-Settings.extension",
      },
    };
  }
  if (system === "windows") {
    return {
      steps: [
        "Open Settings, then System, then Notifications (Notifications & actions on Windows 10).",
        "Turn on Notifications at the top.",
        `Find ${browser} in the list below and turn it on. If it is not there, send the test in step 3 first.`,
        "Turn off Do not disturb (Focus assist on Windows 10) while you work.",
      ],
      settings: { label: "Open Windows Settings", href: "ms-settings:notifications" },
    };
  }
  return {
    steps: [`In your computer's settings, open Notifications and allow them for ${browser}.`],
    settings: null,
  };
}
