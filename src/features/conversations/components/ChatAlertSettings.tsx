"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { Bell, BellOff, Volume2, VolumeX } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useChatAlertPreferences } from "../state/useChatAlertPreferences";
import { playChatSound } from "../utils/chatSound";

const permissionNow = (): NotificationPermission =>
  typeof window !== "undefined" && "Notification" in window ? Notification.permission : "denied";

/** What the browser allows. Shared, so that the bell follows the answer to the offer. */
const usePopUpPermission = create(() => ({ permission: permissionNow() }));

/** Asks the browser, which only a click may do. */
async function allowPopUps() {
  if (permissionNow() === "default") await Notification.requestPermission();
  usePopUpPermission.setState({ permission: permissionNow() });
}

const BUTTON =
  "flex size-7 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none";

/** The two switches in the chat dropdown: sound and pop-ups, for this browser. */
export function ChatAlertSettings() {
  const { sound, popUps, set } = useChatAlertPreferences();
  const { permission } = usePopUpPermission();
  const popUpsOn = popUps && permission === "granted";

  // The dropdown has just opened: it may have changed in the browser's own settings.
  useEffect(() => usePopUpPermission.setState({ permission: permissionNow() }), []);

  const togglePopUps = async () => {
    if (popUpsOn) return set({ popUps: false });
    set({ popUps: true });
    await allowPopUps();
  };

  return (
    <div className="flex items-center gap-1">
      <AppTooltip content={sound ? "Sound is on" : "Sound is off"} side="bottom">
        <button
          type="button"
          aria-label="Sound for new messages"
          aria-pressed={sound}
          onClick={() => {
            set({ sound: !sound });
            if (!sound) playChatSound("direct");
          }}
          className={BUTTON}
        >
          {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
        </button>
      </AppTooltip>
      <AppTooltip
        content={
          permission === "denied"
            ? "Your browser blocks pop-ups from Dash. Allow notifications in its settings for this site."
            : popUpsOn
              ? "Pop-ups for mentions and replies are on"
              : "Pop-ups for mentions and replies are off"
        }
        side="bottom"
      >
        <button
          type="button"
          aria-label="Pop-ups for mentions and replies"
          aria-pressed={popUpsOn}
          onClick={() => void togglePopUps()}
          className={BUTTON}
        >
          {popUpsOn ? <Bell className="size-4" /> : <BellOff className="size-4" />}
        </button>
      </AppTooltip>
    </div>
  );
}

/** Offers the pop-ups once, as the browser needs a click before it asks. */
export function PopUpsOffer() {
  const { offerDismissed, set } = useChatAlertPreferences();
  const { permission } = usePopUpPermission();
  if (offerDismissed || permission !== "default") return null;

  return (
    <div className="flex flex-shrink-0 items-center gap-2 border-b border-gray-200 bg-blue-50 px-4 py-2">
      <p className="flex-1 text-xs text-gray-700">
        Get a pop-up when someone mentions you or replies to you.
      </p>
      <button
        type="button"
        onClick={() => set({ offerDismissed: true })}
        className="cursor-pointer text-xs text-gray-500 hover:text-gray-800"
      >
        Not now
      </button>
      <PrimaryButton
        type="button"
        className="!px-2.5 !py-1 text-xs"
        onClick={async () => {
          set({ popUps: true });
          await allowPopUps();
        }}
      >
        Turn on
      </PrimaryButton>
    </div>
  );
}
