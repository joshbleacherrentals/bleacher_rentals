import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** "Jane Smith" → "JS"; "?" for no name. */
export function nameInitials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? "");
  return letters.toUpperCase() || "?";
}

/** Messages of one person this close together show the name and picture once. */
const GROUP_MS = 5 * 60 * 1000;

type Sent = { author: string; at: string };

/** Whether a message goes under the one before it, without the name again. */
export function continuesGroup(previous: Sent | null, message: Sent): boolean {
  if (!previous || previous.author !== message.author) return false;
  const gap = Date.parse(message.at) - Date.parse(previous.at);
  return gap >= 0 && gap < GROUP_MS;
}

/** Someone keeps the same color; ours is always light blue. */
const OTHERS = ["bg-greenAccent", "bg-darkBlue", "bg-gray-500"];
function avatarColor(name: string, mine: boolean): string {
  if (mine) return "bg-lightBlue";
  const sum = [...name].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return OTHERS[sum % OTHERS.length];
}

/** "9:41 AM" → "9:41", which fits under a picture. */
const shortTime = (time: string) => time.replace(/\s*[ap]\.?m\.?$/i, "");

/**
 * One message in a conversation, the same look everywhere: the internal chat and Allô texts. Everyone
 * is on the left, without bubbles: a picture of initials, the name and time, then the message.
 *
 * `continued` puts it under the same person's last message (`continuesGroup`): no name, and the time
 * on hover. Extras stay with their own feature: `meta` adds to the line of the name, `footer` goes
 * under the message, `actions` are the buttons at the top right (`MessageToolbar`). Other props go to
 * the row itself, so it can be the trigger of a right-click menu.
 */
export function MessageRow({
  mine,
  initials,
  name,
  time,
  continued = false,
  meta,
  footer,
  actions,
  className,
  children,
  ...rowProps
}: {
  mine: boolean;
  initials: string;
  name: string;
  time: string;
  continued?: boolean;
  meta?: ReactNode;
  footer?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
} & ComponentPropsWithRef<"div">) {
  return (
    <div
      {...rowProps}
      className={cn(
        "group/message relative flex gap-2.5 px-4 py-1 transition-colors hover:bg-gray-50",
        !continued && "mt-2",
        className,
      )}
    >
      {continued ? (
        <span className="w-8 shrink-0 pt-0.5 text-right text-xs whitespace-nowrap text-gray-500 opacity-0 group-hover/message:opacity-100">
          {shortTime(time)}
        </span>
      ) : (
        <div
          aria-hidden
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-medium text-white",
            avatarColor(name, mine),
          )}
        >
          {initials}
        </div>
      )}

      <div className="min-w-0 flex-1">
        {(!continued || meta) && (
          <div className="flex items-baseline gap-2">
            {!continued && (
              <>
                <span className="truncate text-sm font-medium text-darkBlue">{name}</span>
                <span className="shrink-0 text-xs text-gray-500">{time}</span>
              </>
            )}
            {meta}
          </div>
        )}
        <div className="text-sm break-words whitespace-pre-wrap text-gray-900">{children}</div>
        {footer}
      </div>
      {actions}
    </div>
  );
}

/** A line across the conversation with a word in it: the day, or where the new messages start. */
export function MessageDivider({ label, accent = false }: { label: string; accent?: boolean }) {
  const line = cn("h-px flex-1", accent ? "bg-lightBlue" : "bg-gray-200");
  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <div className={line} />
      <span
        className={cn("shrink-0 text-xs font-medium", accent ? "text-lightBlue" : "text-gray-500")}
      >
        {label}
      </span>
      <div className={line} />
    </div>
  );
}
