"use client";

import { AppTooltip } from "@/components/AppTooltip";
import { cn } from "@/lib/utils";
import { reactorNames, type MessageReaction } from "../utils/reactions";

type Props = {
  reactions: MessageReaction[];
  userUuid: string | null;
  nameOf: (userUuid: string) => string;
  /** Left out for someone who has not joined the chat: they see the pills but cannot react. */
  onToggle?: (emoji: string) => void;
};

/**
 * The reactions of one message, as on Messenger: pills over the bubble's bottom right edge, each an
 * emoji and how many people used it, mine in blue. Clicking one adds or takes back my own.
 */
export function MessageReactions({ reactions, userUuid, nameOf, onToggle }: Props) {
  if (reactions.length === 0) return null;

  return (
    <div className="relative -mt-1.5 flex flex-wrap justify-end gap-1 pl-2">
      {reactions.map(({ emoji, userUuids }) => {
        const mine = userUuid !== null && userUuids.includes(userUuid);
        const names = reactorNames(userUuids, userUuid, nameOf);
        return (
          <AppTooltip key={emoji} content={names} className="max-w-60">
            <button
              type="button"
              aria-label={`${emoji} ${userUuids.length}: ${names}`}
              aria-pressed={mine}
              aria-disabled={!onToggle}
              onClick={() => onToggle?.(emoji)}
              className={cn(
                "flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs leading-4 shadow-sm transition-colors",
                mine
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-gray-200 bg-white text-gray-600",
                onToggle ? "cursor-pointer hover:border-blue-400" : "cursor-default",
              )}
            >
              <span className="text-sm leading-4">{emoji}</span>
              {userUuids.length}
            </button>
          </AppTooltip>
        );
      })}
    </div>
  );
}
