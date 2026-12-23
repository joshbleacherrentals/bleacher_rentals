"use client";

import { useState } from "react";
import { DemoFrame } from "@/features/changelog/components/DemoFrame";
import { ChatWindow, Message, Reaction } from "./ChatParts";

const EMOJIS = ["👍", "❤️", "😂", "🎉"];

/** Works like the real thing, but only on this page: nothing is saved. */
export function ReactionsDemo() {
  const [mine, setMine] = useState<string[]>([]);
  const others: Record<string, number> = { "👍": 2 };
  const toggle = (emoji: string) =>
    setMine(mine.includes(emoji) ? mine.filter((e) => e !== emoji) : [...mine, emoji]);

  return (
    <DemoFrame
      hint="Try it: click an emoji, then click it again"
      label="A message you can react to"
    >
      <ChatWindow className="pb-3">
        <Message
          from="ann"
          time="9:41 AM"
          footer={
            <div className="mt-1 flex h-6 flex-wrap gap-1">
              {EMOJIS.map((emoji) => {
                const isMine = mine.includes(emoji);
                const count = (others[emoji] ?? 0) + (isMine ? 1 : 0);
                if (count === 0) return null;
                return (
                  <button
                    key={emoji}
                    type="button"
                    aria-pressed={isMine}
                    onClick={() => toggle(emoji)}
                    className="cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
                  >
                    <Reaction key={count} emoji={emoji} count={count} mine={isMine} />
                  </button>
                );
              })}
            </div>
          }
        >
          We got the Spring Fair booking!
        </Message>
        <div className="mt-2 ml-[58px] flex w-fit gap-1 rounded-full border border-gray-200 bg-white p-1 shadow-lg">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`React with ${emoji}`}
              onClick={() => toggle(emoji)}
              className="flex size-8 cursor-pointer items-center justify-center rounded-full text-lg transition-transform hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none motion-safe:hover:scale-125"
            >
              {emoji}
            </button>
          ))}
        </div>
      </ChatWindow>
    </DemoFrame>
  );
}
