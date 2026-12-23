import { create } from "zustand";
import { persist } from "zustand/middleware";

type ChatAlertPreferences = {
  sound: boolean;
  popUps: boolean;
  /** The person saw a pop-up of Dash here. Only they can tell: the computer may hide what the browser allows. */
  popUpsSeen: boolean;
  /** The day (YYYY-MM-DD) they asked to be reminded tomorrow. */
  remindedLaterOn: string | null;
  set: (change: Partial<Omit<ChatAlertPreferences, "set">>) => void;
};

/** Sound and pop-ups of the chat, for this browser: a laptop at the office is not the one at home. */
export const useChatAlertPreferences = create<ChatAlertPreferences>()(
  persist(
    (set) => ({
      sound: true,
      popUps: true,
      popUpsSeen: false,
      remindedLaterOn: null,
      set: (change) => set(change),
    }),
    {
      name: "chat-alerts",
      partialize: ({ sound, popUps, popUpsSeen, remindedLaterOn }) => ({
        sound,
        popUps,
        popUpsSeen,
        remindedLaterOn,
      }),
    },
  ),
);
