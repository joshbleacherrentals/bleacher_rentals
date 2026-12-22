"use client";

import { useEffect, useMemo, useState } from "react";
import { BellRing, CheckCircle2 } from "lucide-react";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToday } from "@/features/quotesAndBookings/hooks/useToday";
import { useChatAlertPreferences } from "../state/useChatAlertPreferences";
import {
  askForPopUps,
  followPopUpPermission,
  openPopUpSetup,
  usePopUpSetup,
} from "../state/usePopUpSetup";
import {
  computerOf,
  computerSteps,
  mayAskQuietly,
  popUpReminder,
  unblockSteps,
  type Computer,
  type PopUpReminder,
} from "../utils/popUpSetup";

const REMINDERS: Record<PopUpReminder, { text: string; button: string }> = {
  allow: {
    text: "Notifications are off, so you can miss it when someone mentions you.",
    button: "Turn on notifications",
  },
  blocked: {
    text: "Your browser blocks notifications from Dash, so you can miss it when someone mentions you.",
    button: "Show me how to fix it",
  },
  test: {
    text: "One last step: check that notifications show on this computer.",
    button: "Check now",
  },
};

/**
 * The bar under the header, on every page, until the person has seen a pop-up of Dash in this browser.
 * It can be put off until tomorrow, not closed for good; turning pop-ups off with the bell ends it.
 */
export function PopUpSetup() {
  const computer = useMemo(
    () =>
      typeof window !== "undefined" && "Notification" in window
        ? computerOf(navigator.userAgent, navigator.maxTouchPoints)
        : null,
    [],
  );
  const { popUps, popUpsSeen, remindedLaterOn, set } = useChatAlertPreferences();
  const { permission, isOpen } = usePopUpSetup();
  const today = useToday("America/Toronto");

  useEffect(() => followPopUpPermission(), []);

  if (!computer) return null;
  const reminder = popUpReminder({ permission, popUps, popUpsSeen, remindedLaterOn, today });

  return (
    <>
      {reminder && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-gray-200 bg-amber-50 px-4 py-1.5 text-sm text-amber-700"
        >
          <BellRing className="size-4 shrink-0" aria-hidden />
          <span>{REMINDERS[reminder].text}</span>
          <PrimaryButton
            type="button"
            className="!px-3 !py-1 text-sm"
            onClick={() => {
              openPopUpSetup();
              if (reminder === "allow") void askForPopUps();
            }}
          >
            {REMINDERS[reminder].button}
          </PrimaryButton>
          <button
            type="button"
            onClick={() => set({ remindedLaterOn: today })}
            className="cursor-pointer rounded-md text-xs underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
          >
            Remind me tomorrow
          </button>
        </div>
      )}
      <Dialog open={isOpen} onOpenChange={(open) => usePopUpSetup.setState({ isOpen: open })}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <SetupSteps computer={computer} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SetupSteps({ computer }: { computer: Computer }) {
  const { permission } = usePopUpSetup();
  const { popUpsSeen, set } = useChatAlertPreferences();
  /** Nothing yet, sent and waiting for the answer, or not seen. */
  const [test, setTest] = useState<"none" | "sent" | "missed">("none");
  const isAllowed = permission === "granted";
  const { steps, settings } = computerSteps(computer);

  const sendTest = () => {
    try {
      new Notification("Notifications from Dash work", {
        body: "You get one when someone mentions you or replies to you.",
        // A new tag each time: a second one with the same tag would replace the first without showing.
        tag: `dash-test-${Date.now()}`,
        icon: "/favicon.png",
        silent: true,
      });
      setTest("sent");
    } catch {
      setTest("missed");
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Turn on notifications</DialogTitle>
        <DialogDescription>
          See it at once when someone mentions you or replies to you, even in another window. Dash
          must be open in a tab.
        </DialogDescription>
      </DialogHeader>

      <Step number={1} title="Allow them in your browser" isDone={isAllowed}>
        {permission === "default" && (
          <>
            <p>
              Click the button, then choose Allow in the question your browser shows.
              {mayAskQuietly(computer) &&
                " If you see no question, click the small bell in the address bar."}
            </p>
            <PrimaryButton
              type="button"
              className="mt-2 !px-3 !py-1.5 text-sm"
              onClick={() => void askForPopUps()}
            >
              Allow notifications
            </PrimaryButton>
          </>
        )}
        {permission === "denied" && (
          <>
            <p>They are blocked now. To allow them:</p>
            <Steps items={unblockSteps(computer)} />
          </>
        )}
      </Step>

      <Step number={2} title="Allow them on your computer" isDone={popUpsSeen && isAllowed}>
        {!(popUpsSeen && isAllowed) && (
          <>
            <Steps items={steps} />
            {settings && (
              <Button asChild variant="outline" size="sm" className="mt-2">
                <a href={settings.href}>{settings.label}</a>
              </Button>
            )}
          </>
        )}
      </Step>

      <Step number={3} title="Check that it works" isDone={popUpsSeen && isAllowed}>
        {!isAllowed ? (
          <p>Do step 1 first.</p>
        ) : test === "sent" ? (
          <>
            <p>We sent you a notification, in a corner of your screen. Did you see it?</p>
            <div className="mt-2 flex gap-2">
              <PrimaryButton
                type="button"
                className="!px-3 !py-1.5 text-sm"
                onClick={() => {
                  set({ popUpsSeen: true, popUps: true });
                  setTest("none");
                }}
              >
                Yes, I saw it
              </PrimaryButton>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  set({ popUpsSeen: false });
                  setTest("missed");
                }}
              >
                No
              </Button>
            </div>
          </>
        ) : (
          <>
            {test === "missed" && (
              <p className="mb-2 text-amber-700">
                Your computer is hiding it. Go through step 2, then try again.
              </p>
            )}
            {popUpsSeen && <p>All set. You can close this window.</p>}
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={sendTest}>
              {test === "missed" || popUpsSeen ? "Send another test" : "Send a test notification"}
            </Button>
          </>
        )}
      </Step>
    </>
  );
}

function Step({
  number,
  title,
  isDone,
  children,
}: {
  number: number;
  title: string;
  isDone: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex gap-3">
      {isDone ? (
        <CheckCircle2 className="size-6 shrink-0 text-green-700" aria-label="Done" />
      ) : (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-700">
          {number}
        </span>
      )}
      <div className="min-w-0 flex-1 text-sm text-gray-700">
        <h3 className="mb-1 font-semibold text-gray-900">{title}</h3>
        {children}
      </div>
    </section>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-4">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
