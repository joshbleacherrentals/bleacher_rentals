"use client";

import { Bell, BellOff, Volume2, VolumeX } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { useChatAlertPreferences } from "../state/useChatAlertPreferences";
import { askForPopUps, openPopUpSetup, usePopUpSetup } from "../state/usePopUpSetup";
import { playChatSound } from "../utils/chatSound";

const BUTTON =
  "flex size-7 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none";

/** The two switches in the chat dropdown: sound and pop-ups, for this browser. */
export function ChatAlertSettings() {
  const { sound, popUps, popUpsSeen, set } = useChatAlertPreferences();
  const { permission } = usePopUpSetup();
  const popUpsOn = popUps && permission === "granted";

  const togglePopUps = async () => {
    if (popUpsOn) return set({ popUps: false });
    set({ popUps: true });
    // Until the person has seen one here, the instructions come along.
    if (permission !== "granted" || !popUpsSeen) openPopUpSetup();
    await askForPopUps();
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
            ? "Your browser blocks notifications from Dash. Click to see how to allow them."
            : popUpsOn
              ? "Notifications for mentions and replies are on"
              : "Notifications for mentions and replies are off"
        }
        side="bottom"
      >
        <button
          type="button"
          aria-label="Notifications for mentions and replies"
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
