"use client";

import Image from "next/image";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { useDemoLoop } from "@/features/changelog/hooks/useDemoLoop";
import { cn } from "@/lib/utils";

//             working  message  working  mention
const STEPS = [1500, 3000, 1200, 4500] as const;

export function NotificationDemo() {
  const loop = useDemoLoop(STEPS);
  const { step } = loop;
  return (
    <DemoFrame
      loop={loop}
      label="While you work in another window, a notification slides in: a message from Sam Reed, then a mention from Ann Lee."
    >
      <div className="relative h-64 overflow-hidden rounded-lg border border-gray-200 bg-gray-200 shadow-sm">
        <div className="absolute inset-x-6 top-10 bottom-0 rounded-t-lg border border-gray-300 bg-white sm:inset-x-14">
          <div className="flex gap-1.5 border-b border-gray-200 px-3 py-2">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-2 rounded-full bg-gray-300" />
            ))}
          </div>
          <div className="grid grid-cols-4 gap-px bg-gray-200">
            {Array.from({ length: 28 }, (_, cell) => (
              <span key={cell} className="flex h-7 items-center bg-white px-2">
                <span
                  className="h-1.5 rounded-full bg-gray-200"
                  style={{ width: `${30 + ((cell * 37) % 60)}%` }}
                />
              </span>
            ))}
          </div>
        </div>
        <Notification shown={step === 1} title="Sam Reed" chat="Ticket: Fix the login">
          I found it. The fix is on its way.
        </Notification>
        <Notification shown={step === 3} title="Ann Lee mentioned you" chat="Event: Spring Fair">
          Can you call the site today?
        </Notification>
      </div>
    </DemoFrame>
  );
}

function Notification({
  shown,
  title,
  chat,
  children,
}: {
  shown: boolean;
  title: string;
  chat: string;
  children: string;
}) {
  return (
    <div
      className={cn(
        "absolute top-3 right-3 flex w-72 max-w-[calc(100%-1.5rem)] gap-3 rounded-xl border border-gray-200 bg-white/95 p-3 shadow-lg transition-all duration-500 ease-out",
        shown ? "translate-x-0 opacity-100" : "translate-x-[110%] opacity-0",
      )}
    >
      <Image
        src="/changelog/1.52.0-dash-icon.png"
        alt=""
        width={36}
        height={36}
        className="size-9 shrink-0 self-center rounded-lg"
      />
      <div className="min-w-0 text-sm leading-5 text-gray-900">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate">{chat}</p>
        <p className="truncate">{children}</p>
      </div>
    </div>
  );
}
