import { continuesGroup } from "@/components/MessageRow";
import type { ChatMessage } from "../hooks/useConversationMessages";

export type FeedPlace = {
  /** First message of a day: a line with the day goes above it. */
  newDay: boolean;
  /** Under the same person's last message, without the name again. */
  continued: boolean;
  /** The last one before another person, a line or a pause. */
  endsGroup: boolean;
};

type FeedMessage = Pick<ChatMessage, "id" | "user_uuid" | "created_at" | "is_system">;

/** How each message sits in the feed. `dividerId` is the message the "New messages" line is above. */
export function placeMessages(
  messages: readonly FeedMessage[],
  dividerId: string | null,
): FeedPlace[] {
  const places = messages.map((message, i): FeedPlace => {
    const previous = messages[i - 1];
    const newDay =
      !previous ||
      new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString();
    const continued =
      !newDay &&
      !message.is_system &&
      !previous.is_system &&
      message.id !== dividerId &&
      continuesGroup(
        { author: previous.user_uuid, at: previous.created_at },
        { author: message.user_uuid, at: message.created_at },
      );
    return { newDay, continued, endsGroup: true };
  });
  return places.map((place, i) => ({ ...place, endsGroup: !places[i + 1]?.continued }));
}

/** "Today", "Yesterday", "Monday, December 7", with the year when it is another one. */
export function feedDay(iso: string, now: Date): string {
  const date = new Date(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}
