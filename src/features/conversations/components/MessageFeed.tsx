"use client";

import { memo, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Check, CheckCheck } from "lucide-react";
import { displayName, initials } from "@/app/roadmap/_lib/hooks/useRoadmapUsers";
import type { SimpleUser } from "@/app/roadmap/_lib/types";
import { MessageDivider, MessageRow } from "@/components/MessageRow";
import { cn } from "@/lib/utils";
import type { ChatEligibleUser } from "../hooks/useChatEligibleUsers";
import type { MentionsByMessage } from "../hooks/useConversationMentions";
import type { ChatMessage } from "../hooks/useConversationMessages";
import type { ReadReceipt, ReadReceiptDetailsMap, ReadReceiptMap } from "../hooks/useReadReceipts";
import type { MessageAttachment } from "../utils/attachments";
import type { MessageGif } from "../utils/gifs";
import { feedDay, placeMessages } from "../utils/messageFeed";
import type { ReactionsByMessage } from "../utils/reactions";
import { MessageAttachments } from "./MessageAttachments";
import { MessageBody } from "./MessageBody";
import { MessageContextMenu, MessageToolbar, type MessageActions } from "./MessageContextMenu";
import { MessageGifImage } from "./MessageGifImage";
import { MessageReactions } from "./MessageReactions";
import { MessageReplyQuote, replyQuotePreview } from "./MessageReplyQuote";

const NO_FILES: MessageAttachment[] = [];

type Props = {
  messages: ChatMessage[];
  /** The message the "New messages" line goes above. */
  dividerId: string | null;
  userUuid: string | null;
  canWrite: boolean;
  userMap: Map<string, SimpleUser>;
  everyone: ChatEligibleUser[];
  supabase: SupabaseClient<any>;
  receiptsByMessage: ReadReceiptMap;
  receiptDetailsByMessage: ReadReceiptDetailsMap;
  mentionsByMessage: MentionsByMessage;
  reactionsByMessage: ReactionsByMessage;
  attachmentsByMessage: Map<string, MessageAttachment[]>;
  editingMessageId: string | null;
  highlightedMessageId: string | null;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onReply: (messageId: string, authorUuid: string, body: string, gif: MessageGif | null) => void;
  onEdit: (messageId: string, body: string) => void;
  onViewReadReceipts: (receipts: ReadReceipt[]) => void;
  onJump: (messageId: string) => void;
};

/**
 * The messages of a chat. Memoized: the text being typed lives in the chat around it, and drawing every
 * message again on each key press makes typing lag. Every prop must keep its identity between key
 * presses, so no inline functions or objects.
 */
export const MessageFeed = memo(function MessageFeed({
  messages,
  dividerId,
  userUuid,
  canWrite,
  userMap,
  everyone,
  supabase,
  receiptsByMessage,
  receiptDetailsByMessage,
  mentionsByMessage,
  reactionsByMessage,
  attachmentsByMessage,
  editingMessageId,
  highlightedMessageId,
  onToggleReaction,
  onReply,
  onEdit,
  onViewReadReceipts,
  onJump,
}: Props) {
  /** On a touch screen, which has no hover: the message whose buttons are shown. */
  const [tappedMessageId, setTappedMessageId] = useState<string | null>(null);
  const places = useMemo(() => placeMessages(messages, dividerId), [messages, dividerId]);
  const messagesById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );

  if (messages.length === 0) {
    return (
      <p className="text-sm text-gray-400 italic text-center py-8">
        No messages yet. Start the conversation.
      </p>
    );
  }
  return messages.map((msg, index) => {
    const { newDay, continued, endsGroup } = places[index];
    const lines = (
      <>
        {newDay && <MessageDivider label={feedDay(msg.created_at, new Date())} />}
        {msg.id === dividerId && (
          <div data-new-messages-divider>
            <MessageDivider label="New messages" accent />
          </div>
        )}
      </>
    );

    if (msg.is_system) {
      return (
        <div key={msg.id}>
          {lines}
          <p className="px-4 py-1 text-center text-xs text-gray-500">{msg.body}</p>
        </div>
      );
    }

    const isMe = msg.user_uuid === userUuid;
    const user = userMap.get(msg.user_uuid);
    const readers = receiptsByMessage.get(msg.id) ?? [];
    const readByOthers = readers.filter((uuid) => uuid !== msg.user_uuid);
    const readReceipts = (receiptDetailsByMessage.get(msg.id) ?? []).filter(
      (r) => r.userUuid !== msg.user_uuid,
    );
    const mentionsMe =
      Boolean(userUuid) && (mentionsByMessage.get(msg.id)?.includes(userUuid!) ?? false);
    const iHaveRead = Boolean(userUuid && readers.includes(userUuid));
    const showMentionHighlight = mentionsMe && !isMe && !iHaveRead;
    const isHighlighted = highlightedMessageId === msg.id;
    const files = attachmentsByMessage.get(msg.id) ?? NO_FILES;
    const parentMessage = msg.reply_to_message_id
      ? messagesById.get(msg.reply_to_message_id)
      : undefined;

    const actions: MessageActions = {
      body: msg.body,
      onReact: canWrite ? (emoji) => onToggleReaction(msg.id, emoji) : undefined,
      onReply: canWrite ? () => onReply(msg.id, msg.user_uuid, msg.body, msg.gif) : undefined,
      onEdit: isMe && canWrite ? () => onEdit(msg.id, msg.body) : undefined,
      onViewReadReceipts: isMe ? () => onViewReadReceipts(readReceipts) : undefined,
    };

    return (
      <div key={msg.id} id={`chat-msg-${msg.id}`}>
        {lines}
        <MessageContextMenu actions={actions}>
          <MessageRow
            mine={isMe}
            initials={initials(user)}
            name={isMe ? "You" : displayName(user)}
            time={new Date(msg.created_at).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })}
            continued={continued}
            className={cn(
              showMentionHighlight && "bg-amber-50 hover:bg-amber-50",
              editingMessageId === msg.id && "bg-blue-50 hover:bg-blue-50",
              isHighlighted && "bg-amber-100 duration-300 hover:bg-amber-100",
            )}
            onPointerUp={(event) => {
              if (event.pointerType === "touch") setTappedMessageId(msg.id);
            }}
            actions={<MessageToolbar actions={actions} shown={tappedMessageId === msg.id} />}
            footer={
              <>
                {msg.edited_at && <p className="text-xs text-gray-500">Edited</p>}
                <MessageReactions
                  reactions={reactionsByMessage.get(msg.id) ?? []}
                  userUuid={userUuid}
                  nameOf={(uuid) => displayName(userMap.get(uuid))}
                  onToggle={actions.onReact}
                />
                {isMe && endsGroup && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                    {readByOthers.length > 0 ? (
                      <>
                        <CheckCheck className="size-3 text-lightBlue" />
                        Read by {readByOthers.length}
                      </>
                    ) : (
                      <>
                        <Check className="size-3" />
                        Sent
                      </>
                    )}
                  </p>
                )}
              </>
            }
          >
            {msg.reply_to_message_id && (
              <MessageReplyQuote
                authorName={
                  parentMessage
                    ? parentMessage.user_uuid === userUuid
                      ? "You"
                      : displayName(userMap.get(parentMessage.user_uuid))
                    : "Deleted message"
                }
                bodyPreview={
                  parentMessage
                    ? replyQuotePreview(
                        parentMessage.body,
                        attachmentsByMessage.get(parentMessage.id),
                        parentMessage.gif,
                      )
                    : ""
                }
                onJump={() => {
                  if (msg.reply_to_message_id) {
                    onJump(msg.reply_to_message_id);
                  }
                }}
              />
            )}
            <MessageAttachments
              supabase={supabase}
              files={files}
              hasText={msg.body.trim() !== ""}
            />
            {msg.gif && <MessageGifImage gif={msg.gif} hasText={msg.body.trim() !== ""} />}
            <MessageBody body={msg.body} members={everyone} currentUserUuid={userUuid} />
          </MessageRow>
        </MessageContextMenu>
      </div>
    );
  });
});
