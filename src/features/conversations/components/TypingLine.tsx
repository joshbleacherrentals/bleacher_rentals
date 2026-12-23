import { cn } from "@/lib/utils";
import { typingText } from "../utils/typingText";

/** Lengths and starts differ, like the lines of the Dash logo. */
const SPEED_LINES = [
  { width: "w-3", delay: 0 },
  { width: "w-2", delay: 120 },
  { width: "w-2.5", delay: 240 },
];

/**
 * "Ann Lee is typing" with speed lines rushing past, between the messages and the text box, so it shows
 * wherever the chat is scrolled. It starts where the words of the messages do. The line keeps its
 * height when nobody types: the messages do not jump.
 */
export function TypingLine({ names }: { names: string[] }) {
  return (
    <div
      role="status"
      // 58px: a MessageRow's padding, picture and gap.
      className="flex h-6 shrink-0 items-center gap-2 pr-4 pl-[58px] text-xs text-gray-500"
    >
      {names.length > 0 && (
        <>
          <span aria-hidden className="flex w-4.5 shrink-0 flex-col gap-0.5 overflow-hidden">
            {SPEED_LINES.map(({ width, delay }) => (
              <span
                key={delay}
                className={cn(
                  "h-0.5 rounded-full bg-lightBlue motion-safe:animate-dash-line",
                  width,
                )}
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
          <span className="truncate">{typingText(names)}</span>
        </>
      )}
    </div>
  );
}
