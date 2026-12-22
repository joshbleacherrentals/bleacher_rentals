import { create } from "zustand";
import { persist } from "zustand/middleware";

type ChatAlertPreferences = {
  sound: boolean;
  popUps: boolean;
  /** "Not now" on the offer to turn pop-ups on. */
  offerDismissed: boolean;
  set: (change: Partial<Omit<ChatAlertPreferences, "set">>) => void;
};

/** Sound and pop-ups of the chat, for this browser: a laptop at the office is not the one at home. */
export const useChatAlertPreferences = create<ChatAlertPreferences>()(
  persist(
    (set) => ({ sound: true, popUps: true, offerDismissed: false, set: (change) => set(change) }),
    {
      name: "chat-alerts",
      partialize: ({ sound, popUps, offerDismissed }) => ({ sound, popUps, offerDismissed }),
    },
  ),
);
