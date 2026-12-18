"use client";

import { MessagesSquare, type LucideIcon } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { conversationKinds } from "../kinds";
import type { ConversationKind } from "../types";
import type { ConversationTopic } from "../utils/topics";

/** All, then one entry per kind of conversation, each with its name and icon. */
export const CONVERSATION_TOPICS: { topic: ConversationTopic; name: string; icon: LucideIcon }[] = [
  { topic: "all", name: "All", icon: MessagesSquare },
  ...(Object.keys(conversationKinds) as ConversationKind[]).map((kind) => ({
    topic: kind,
    name: conversationKinds[kind].topic,
    icon: conversationKinds[kind].icon,
  })),
];

type Props = {
  selected: ConversationTopic;
  onSelect: (topic: ConversationTopic) => void;
  /** Topics holding an unread chat get a dot. */
  hasUnread: (topic: ConversationTopic) => boolean;
};

/** The narrow column of topic icons left of the chat list; the name shows on hover. */
export function ConversationTopicRail({ selected, onSelect, hasUnread }: Props) {
  return (
    <nav
      aria-label="Chat topics"
      className="flex w-14 flex-shrink-0 flex-col items-center gap-1 border-r border-gray-200 bg-white py-3"
    >
      {CONVERSATION_TOPICS.map(({ topic, name, icon: Icon }) => {
        const active = topic === selected;
        return (
          <AppTooltip key={topic} content={name} side="right">
            <button
              type="button"
              aria-label={name}
              aria-pressed={active}
              onClick={() => onSelect(topic)}
              className={`relative flex size-10 items-center justify-center rounded-lg transition-colors ${
                active
                  ? "bg-blue-50 text-blue-600"
                  : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"
              }`}
            >
              <Icon className="size-5" />
              {hasUnread(topic) && (
                <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-blue-600" />
              )}
            </button>
          </AppTooltip>
        );
      })}
    </nav>
  );
}
