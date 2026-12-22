"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CheckCheck, UserPlus, X, ExternalLink } from "lucide-react";
import { createErrorToast, createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { createSuccessToast } from "@/components/toasts/SuccessToast";
import { displayName, initials, useRoadmapUsers } from "@/app/roadmap/_lib/hooks/useRoadmapUsers";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { sendMessage, updateMessage } from "../db/messages";
import { markMessagesRead } from "../db/readReceipts";
import { toggleMessageReaction } from "../db/reactions";
import { addMentionedMembers, leaveConversation, markConversationUnread } from "../db/membership";
import { subscribeToConversation } from "../db/subscriptions";
import { useConversationMessages } from "../hooks/useConversationMessages";
import { useConversationReadReceipts, type ReadReceipt } from "../hooks/useReadReceipts";
import { useTypingEmitter, useTypingIndicators } from "../hooks/useTypingIndicators";
import { useConversationMemberAccess } from "../hooks/useConversationMemberAccess";
import { chatUserDisplayName, type ChatEligibleUser } from "../hooks/useChatEligibleUsers";
import { useMentionableChatMembers } from "../hooks/useMentionableChatMembers";
import { useConversationMentions } from "../hooks/useConversationMentions";
import { useConversationReactions } from "../hooks/useConversationReactions";
import { useConversationAttachments } from "../hooks/useConversationAttachments";
import { toNewAttachment, usePendingAttachments } from "../hooks/usePendingAttachments";
import { messageTextForEmail, type MessageAttachment } from "../utils/attachments";
import { onDraftChangedElsewhere, readDraft, saveDraft } from "../utils/drafts";
import type { MessageGif } from "../utils/gifs";
import { mentionedOutsideChat, parseMentionedUserIds } from "../utils/mentions";
import { feedDay, placeMessages } from "../utils/messageFeed";
import { type ChatReplyTarget } from "../utils/replyPreview";
import {
  countUnreadMessages,
  findFirstUnreadMessageId,
  isContainerNearBottom,
  scrollContainerToBottom,
  scrollContainerToElement,
  shouldShowNewMessagesDivider,
} from "../utils/unreadMessages";
import { MessageContextMenu, MessageToolbar, type MessageActions } from "./MessageContextMenu";
import { MessageReactions } from "./MessageReactions";
import { MessageReadReceiptsDialog } from "./MessageReadReceiptsDialog";
import { ChatMembersModal } from "./ChatMembersModal";
import { ChatMenuDropdown } from "./ChatMenuDropdown";
import { ChatComposer } from "./ChatComposer";
import { ChatReplyPreview } from "./ChatReplyPreview";
import { MessageAttachments } from "./MessageAttachments";
import { MessageBody } from "./MessageBody";
import { MessageGifImage } from "./MessageGifImage";
import { MessageReplyQuote, replyQuotePreview } from "./MessageReplyQuote";
import { ScrollToBottomButton } from "./ScrollToBottomButton";

import { cn } from "@/lib/utils";
import { AppTooltip } from "@/components/AppTooltip";
import { FileDropOverlay, useFileDrop } from "@/components/media/useFileDrop";
import { MessageDivider, MessageRow } from "@/components/MessageRow";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import { conversationKinds } from "../kinds";
import type { ConversationRef } from "../types";

const NO_FILES: MessageAttachment[] = [];
const EMPTY_DRAFT = { body: "", replyTarget: null, files: [] };

type Props = {
  conversation: ConversationRef;
  className?: string;
  /** Open, close and menu actions for /messages/internal/[conversationId] only. */
  showConversationActions?: boolean;
};

/** A fresh chat for each conversation and account, so nothing of one shows in another. */
export function ConversationChat(props: Props) {
  const userUuid = usePermissionsStore((s) => s.userId);
  return <Chat key={`${userUuid}:${props.conversation.id}`} {...props} />;
}

function Chat({ conversation, className, showConversationActions = false }: Props) {
  const router = useRouter();
  const conversationUuid = conversation.id;
  const kind = conversationKinds[conversation.kind];
  const openLink = kind.openLink(conversationUuid);
  const { messages, isLoading: messagesLoading } = useConversationMessages(conversationUuid);
  const {
    receiptsByMessage,
    receiptDetailsByMessage,
    isLoading: receiptsLoading,
  } = useConversationReadReceipts(conversationUuid);
  const { userMap } = useRoadmapUsers();
  const userUuid = usePermissionsStore((s) => s.userId);
  const { canManageMembers, canWrite, isSubscribed } =
    useConversationMemberAccess(conversationUuid);
  const { mentionable, everyone, inChat } = useMentionableChatMembers(conversationUuid, userUuid);
  const { mentionsByMessage } = useConversationMentions(conversationUuid);
  const { reactionsByMessage } = useConversationReactions(conversationUuid);
  const { attachmentsByMessage } = useConversationAttachments(conversationUuid);
  const supabase = useClerkSupabaseClient();
  // What was being written here before, if it was not sent.
  const [draft] = useState(() => (userUuid ? readDraft(userUuid, conversationUuid) : null));
  const pending = usePendingAttachments(supabase, userUuid, {
    initial: draft?.files ?? NO_FILES,
    isKept: (id) =>
      Boolean(userUuid && readDraft(userUuid, conversationUuid)?.files.some((f) => f.id === id)),
  });
  const { typingUserUuids } = useTypingIndicators(conversationUuid, userUuid);
  const { emitTyping, stopTyping } = useTypingEmitter(conversationUuid, userUuid);

  // The owner's subscription is created and kept by `events_auto_subscribe_owner`
  // (20260709120000), on insert, on owner change, and by that migration's
  // backfill. Re-asserting it from the client raced the trigger into a 23505 the
  // connector treats as fatal, and it also quietly undid "leave chat" for the
  // one person most likely to want it. An owner who left rejoins with the Join
  // button like anyone else.

  const [membersOpen, setMembersOpen] = useState(false);
  const [readReceiptsDialog, setReadReceiptsDialog] = useState<ReadReceipt[] | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  /** On a touch screen, which has no hover: the message whose buttons are shown. */
  const [tappedMessageId, setTappedMessageId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [replyTarget, setReplyTarget] = useState<ChatReplyTarget | null>(
    draft?.replyTarget ?? null,
  );
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [body, setBody] = useState(draft?.body ?? "");
  const [sending, setSending] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [markingUnread, setMarkingUnread] = useState(false);

  const highlightTimeoutRef = useRef<number | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);
  const initialScrollDoneRef = useRef(false);
  const [initialScrollDone, setInitialScrollDone] = useState(false);
  const markReadScheduledRef = useRef(false);
  const initialMessageCountRef = useRef<number | null>(null);

  const [isNearBottom, setIsNearBottom] = useState(true);
  const wasNearBottomRef = useRef(true);

  // Frozen on open — keeps divider visible for this session even after mark-as-read.
  const [openUnreadUi, setOpenUnreadUi] = useState<{
    anchorId: string | null;
    showDivider: boolean;
  } | null>(null);

  // The draft follows every change, so there is nothing left to save when the page goes away.
  const pendingFiles = pending.files;
  useEffect(() => {
    if (!userUuid) return;
    const files = pendingFiles.filter((f) => f.state === "ready").map(toNewAttachment);
    saveDraft(userUuid, conversationUuid, { body, replyTarget, files });
  }, [body, conversationUuid, pendingFiles, replyTarget, userUuid]);

  // The same chat in another tab: what is typed or sent there shows here too.
  const adoptFiles = pending.adopt;
  useEffect(() => {
    if (!userUuid) return;
    return onDraftChangedElsewhere(userUuid, conversationUuid, (changed) => {
      setBody(changed?.body ?? "");
      setReplyTarget(changed?.replyTarget ?? null);
      adoptFiles(changed?.files ?? NO_FILES);
    });
  }, [adoptFiles, conversationUuid, userUuid]);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current !== null) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  const unreadCount = useMemo(
    () => countUnreadMessages(messages, userUuid, receiptsByMessage),
    [messages, receiptsByMessage, userUuid],
  );

  const showScrollToBottomButton = initialScrollDone && !isNearBottom;

  const messagesById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );

  const unreadAnchorId = openUnreadUi?.anchorId ?? null;
  const showDividerBefore = openUnreadUi?.showDivider ?? false;

  const scrollToInitialPosition = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return false;

    if (unreadAnchorId) {
      const divider = container.querySelector<HTMLElement>("[data-new-messages-divider]");
      if (divider) {
        scrollContainerToElement(container, divider);
        return true;
      }

      const messageEl = container.querySelector<HTMLElement>(`#chat-msg-${unreadAnchorId}`);
      if (messageEl) {
        scrollContainerToElement(container, messageEl);
        return true;
      }
    }

    container.scrollTo({ top: container.scrollHeight, behavior: "instant" });
    return true;
  }, [unreadAnchorId]);

  // Pass 1: snapshot unread anchor after queries settle. Pass 2: scroll once divider is in DOM.
  useLayoutEffect(() => {
    if (initialScrollDoneRef.current) return;
    if (messagesLoading || receiptsLoading || !userUuid || messages.length === 0) return;

    if (openUnreadUi === null) {
      const anchorId = findFirstUnreadMessageId(messages, userUuid, receiptsByMessage);
      setOpenUnreadUi({
        anchorId,
        showDivider: shouldShowNewMessagesDivider(messages, anchorId),
      });
      return;
    }

    const runScroll = () => {
      if (initialScrollDoneRef.current) return;
      if (!scrollToInitialPosition()) return;

      initialScrollDoneRef.current = true;
      setInitialScrollDone(true);

      if (!markReadScheduledRef.current) {
        markReadScheduledRef.current = true;
        initialMessageCountRef.current = messages.length;
        window.setTimeout(() => {
          if (conversationUuid && userUuid) void markMessagesRead(conversationUuid, userUuid);
        }, 400);
      }
    };

    runScroll();
    const retry = window.setTimeout(runScroll, 100);
    return () => window.clearTimeout(retry);
  }, [
    conversationUuid,
    messages,
    messages.length,
    messagesLoading,
    openUnreadUi,
    receiptsByMessage,
    receiptsLoading,
    scrollToInitialPosition,
    userUuid,
    unreadAnchorId,
  ]);

  // Track scroll position — auto-scroll only when pinned to bottom.
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const updateNearBottom = () => {
      const near = isContainerNearBottom(container);
      const becameNearBottom = near && !wasNearBottomRef.current;
      wasNearBottomRef.current = near;
      setIsNearBottom(near);

      if (becameNearBottom && initialScrollDoneRef.current && conversationUuid && userUuid) {
        void markMessagesRead(conversationUuid, userUuid);
      }
    };

    updateNearBottom();
    container.addEventListener("scroll", updateNearBottom, { passive: true });
    return () => container.removeEventListener("scroll", updateNearBottom);
  }, [conversationUuid, messages.length, openUnreadUi, userUuid]);

  const handleScrollToBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    scrollContainerToBottom(container);
    setIsNearBottom(true);
    if (conversationUuid && userUuid) void markMessagesRead(conversationUuid, userUuid);
  }, [conversationUuid, userUuid]);

  // New messages: auto-scroll + mark read only when already at the bottom.
  useEffect(() => {
    if (!initialScrollDoneRef.current) return;

    const container = scrollContainerRef.current;
    if (!container) return;

    if (messages.length > prevCountRef.current && isNearBottom) {
      scrollContainerToBottom(container);
      if (conversationUuid && userUuid) void markMessagesRead(conversationUuid, userUuid);
    }

    prevCountRef.current = messages.length;
  }, [conversationUuid, isNearBottom, messages.length, userUuid]);

  // A new pill or a file makes its message taller: someone reading the bottom stays there.
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container && initialScrollDoneRef.current && wasNearBottomRef.current) {
      scrollContainerToBottom(container);
    }
  }, [attachmentsByMessage, reactionsByMessage]);

  // A reaction to my message flags this chat unread; at the bottom of the open chat I have seen it,
  // as with a new message.
  const reactionsToMeCount = useMemo(
    () =>
      messages
        .filter((message) => message.user_uuid === userUuid)
        .flatMap((message) => reactionsByMessage.get(message.id) ?? [])
        .reduce((n, { userUuids }) => n + userUuids.filter((uuid) => uuid !== userUuid).length, 0),
    [messages, reactionsByMessage, userUuid],
  );
  const prevReactionsToMeRef = useRef(0);
  useEffect(() => {
    const added = reactionsToMeCount > prevReactionsToMeRef.current;
    prevReactionsToMeRef.current = reactionsToMeCount;
    if (added && initialScrollDoneRef.current && wasNearBottomRef.current && userUuid) {
      void markMessagesRead(conversationUuid, userUuid);
    }
  }, [conversationUuid, reactionsToMeCount, userUuid]);

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!userUuid || !canWrite) return;
      try {
        await toggleMessageReaction(messageId, userUuid, emoji);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        createErrorToast(["Reaction failed", message]);
      }
    },
    [canWrite, userUuid],
  );

  const typingNames = typingUserUuids.map((uuid) => displayName(userMap.get(uuid))).filter(Boolean);

  /** The people just mentioned join the chat. The message is already sent: a failure says only this. */
  const addToChat = useCallback(
    async (people: ChatEligibleUser[]) => {
      if (!userUuid || people.length === 0) return;
      const names = people.map((p) => ({ userUuid: p.userUuid, name: chatUserDisplayName(p) }));
      try {
        const actor = { userUuid, name: displayName(userMap.get(userUuid)) };
        await addMentionedMembers(conversation, actor, names);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        createErrorToastNoThrow([
          `${names.map((n) => n.name).join(", ")} could not be added to the chat`,
          message,
        ]);
      }
    },
    [conversation, userMap, userUuid],
  );

  const handleSend = useCallback(async () => {
    const { files, allReady, sendWith } = pending;
    if ((!body.trim() && files.length === 0) || !allReady) return;
    if (!userUuid || !canWrite || sending) return;
    setSending(true);
    stopTyping();
    try {
      const trimmedBody = body.trim();
      const mentionedUserUuids = parseMentionedUserIds(trimmedBody, mentionable);
      const toAdd = mentionedOutsideChat(trimmedBody, mentionable, inChat);
      // What the emails quote: the text, and the names of the files.
      const messageBody = messageTextForEmail(trimmedBody, files);
      await sendWith(async (id, attachments) => {
        await sendMessage({
          id,
          conversation,
          userUuid,
          body: trimmedBody,
          mentionedUserUuids,
          replyToMessageId: replyTarget?.messageId ?? null,
          attachments,
        });
        // Here, and not only once the box is empty: the chat may be left while it is being sent.
        saveDraft(userUuid, conversationUuid, EMPTY_DRAFT);
      });
      setBody("");
      setReplyTarget(null);
      await addToChat(toAdd);
      requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        if (container) scrollContainerToBottom(container);
      });

      // Fire and forget, for a kind that notifies on every message (the backlog). The route works out
      // who else is in the chat.
      if (kind.notifyNewMessage) {
        kind.notifyNewMessage(conversationUuid, {
          senderUserUuid: userUuid,
          senderName: displayName(userMap.get(userUuid)),
          messageBody,
          addedUserUuids: toAdd.map((p) => p.userUuid),
        });
      }

      // Fire-and-forget email notification for @mentioned users only.
      if (mentionedUserUuids.length > 0) {
        kind.notifyMentions(conversationUuid, {
          senderUserUuid: userUuid,
          senderName: displayName(userMap.get(userUuid)),
          messageBody,
          mentionedUserUuids,
        });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToast(["Send failed", message]);
    } finally {
      setSending(false);
    }
  }, [
    addToChat,
    body,
    canWrite,
    conversation,
    conversationUuid,
    kind,
    inChat,
    mentionable,
    pending,
    replyTarget,
    sending,
    stopTyping,
    userMap,
    userUuid,
  ]);

  /** Sends a GIF at once, on its own: the text and files in the box stay there. */
  const handleSendGif = useCallback(
    async (gif: MessageGif) => {
      if (!userUuid || !canWrite) return;
      try {
        await sendMessage({
          conversation,
          userUuid,
          body: "",
          replyToMessageId: replyTarget?.messageId ?? null,
          gif,
        });
        setReplyTarget(null);
        requestAnimationFrame(() => {
          const container = scrollContainerRef.current;
          if (container) scrollContainerToBottom(container);
        });
        kind.notifyNewMessage?.(conversationUuid, {
          senderUserUuid: userUuid,
          senderName: displayName(userMap.get(userUuid)),
          messageBody: `GIF: ${gif.title}`,
          addedUserUuids: [],
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        createErrorToastNoThrow(["The GIF was not sent", message]);
      }
    },
    [canWrite, conversation, conversationUuid, kind, replyTarget, userMap, userUuid],
  );

  const jumpToMessage = useCallback((messageId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const el = container.querySelector<HTMLElement>(`#chat-msg-${messageId}`);
    if (!el) return;

    scrollContainerToElement(container, el, { smooth: true, offsetPx: 12 });
    setHighlightedMessageId(messageId);

    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = window.setTimeout(() => {
      setHighlightedMessageId(null);
      highlightTimeoutRef.current = null;
    }, 1000);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingMessageId(null);
    setEditBody("");
  }, []);

  const startEdit = useCallback((messageId: string, messageBody: string) => {
    setReplyTarget(null);
    setEditingMessageId(messageId);
    setEditBody(messageBody);
  }, []);

  const startReply = useCallback(
    (messageId: string, authorUuid: string, messageBody: string, gif: MessageGif | null) => {
      cancelEdit();
      setReplyTarget({
        messageId,
        authorName: authorUuid === userUuid ? "You" : displayName(userMap.get(authorUuid)),
        bodyPreview: replyQuotePreview(messageBody, attachmentsByMessage.get(messageId), gif),
      });
    },
    [attachmentsByMessage, cancelEdit, userMap, userUuid],
  );

  /** A message with files or a GIF needs no text. */
  const mayBeEmpty = useCallback(
    (messageId: string) =>
      attachmentsByMessage.has(messageId) || Boolean(messagesById.get(messageId)?.gif),
    [attachmentsByMessage, messagesById],
  );

  const handleSaveEdit = useCallback(async () => {
    if (!editingMessageId || !userUuid || !canWrite) return;
    if (!editBody.trim() && !mayBeEmpty(editingMessageId)) return;

    setSavingEdit(true);
    stopTyping();
    try {
      const trimmedBody = editBody.trim();
      const previousMentions = mentionsByMessage.get(editingMessageId) ?? [];
      const mentionedUserUuids = parseMentionedUserIds(trimmedBody, mentionable);

      await updateMessage({
        messageId: editingMessageId,
        body: trimmedBody,
        mentionedUserUuids,
      });

      const newlyMentioned = mentionedUserUuids.filter(
        (uuid) => uuid !== userUuid && !previousMentions.includes(uuid),
      );
      if (newlyMentioned.length > 0) {
        // Only the new ones: fixing a typo does not bring back someone who has left.
        await addToChat(
          mentionedOutsideChat(trimmedBody, mentionable, inChat).filter((p) =>
            newlyMentioned.includes(p.userUuid),
          ),
        );
        kind.notifyMentions(conversationUuid, {
          senderUserUuid: userUuid,
          senderName: displayName(userMap.get(userUuid)),
          messageBody: trimmedBody,
          mentionedUserUuids: newlyMentioned,
        });
      }

      cancelEdit();
      createSuccessToast(["Message updated."]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToast(["Edit failed", message]);
    } finally {
      setSavingEdit(false);
    }
  }, [
    addToChat,
    cancelEdit,
    canWrite,
    editBody,
    editingMessageId,
    conversationUuid,
    kind,
    inChat,
    mentionable,
    mayBeEmpty,
    mentionsByMessage,
    stopTyping,
    userMap,
    userUuid,
  ]);

  const handleMarkUnread = useCallback(async () => {
    if (!userUuid || markingUnread) return;

    setMarkingUnread(true);
    try {
      await markConversationUnread(conversationUuid, userUuid);
      createSuccessToast(["Chat marked as unread."]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToast(["Failed to mark chat as unread", message]);
    } finally {
      setMarkingUnread(false);
    }
  }, [conversationUuid, markingUnread, userUuid]);

  const handleJoinChat = useCallback(async () => {
    if (!userUuid || joining) return;

    setJoining(true);
    try {
      await subscribeToConversation(conversation, userUuid);
      await sendMessage({
        conversation,
        userUuid,
        body: `${displayName(userMap.get(userUuid))} joined the chat.`,
        isSystem: true,
      });
      createSuccessToast(["You joined the chat."]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToast(["Failed to join chat", message]);
    } finally {
      setJoining(false);
    }
  }, [conversation, joining, userMap, userUuid]);

  const handleLeaveChat = useCallback(async () => {
    if (!userUuid || leaving || !isSubscribed) return;

    setLeaving(true);
    try {
      await leaveConversation(conversation, userUuid, displayName(userMap.get(userUuid)));
      createSuccessToast(["You left the chat."]);
      setMembersOpen(false);
      if (showConversationActions) {
        router.push("/messages/internal");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      createErrorToast(["Failed to leave chat", message]);
    } finally {
      setLeaving(false);
    }
  }, [conversation, isSubscribed, leaving, router, showConversationActions, userMap, userUuid]);

  const dividerId = showDividerBefore ? unreadAnchorId : null;
  const places = useMemo(() => placeMessages(messages, dividerId), [messages, dividerId]);

  // Files dropped anywhere on the chat, but not on an edit, which changes the text only.
  const { dragging, dropProps } = useFileDrop(
    (files) => void pending.add(files),
    canWrite && !editingMessageId,
  );

  return (
    <div
      {...dropProps}
      className={cn(
        "relative flex flex-col h-[520px] min-h-0 border rounded-lg overflow-hidden bg-white",
        className,
      )}
    >
      {dragging && <FileDropOverlay />}
      <div className="px-4 py-3 border-b bg-white flex-shrink-0 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Internal discussion</h3>
          <p className="text-xs text-gray-500 mt-0.5">{kind.description}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {showConversationActions && (
            <AppTooltip content={openLink.label} side="bottom">
              <Link
                href={openLink.href}
                className="p-2 rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition cursor-pointer"
                aria-label={openLink.label}
              >
                <ExternalLink className="size-4" />
              </Link>
            </AppTooltip>
          )}
          {isSubscribed ? (
            <ChatMenuDropdown
              canManageMembers={canManageMembers}
              onChatMembers={() => setMembersOpen(true)}
              onLeaveChat={() => void handleLeaveChat()}
              onMarkUnread={() => void handleMarkUnread()}
              leaveDisabled={leaving}
              markUnreadDisabled={markingUnread}
            />
          ) : (
            <button
              type="button"
              onClick={() => void handleJoinChat()}
              disabled={joining}
              className="px-3 py-1.5 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              <UserPlus className="size-4" />
              {joining ? "Joining…" : "Join chat"}
            </button>
          )}
          {showConversationActions && (
            <AppTooltip content="Close chat" side="bottom">
              <button
                type="button"
                onClick={() => router.push("/messages/internal")}
                className="p-2 rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition cursor-pointer"
                aria-label="Close chat"
              >
                <X className="size-4" />
              </button>
            </AppTooltip>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <div ref={scrollContainerRef} className="absolute inset-0 overflow-y-auto py-3">
          {messages.length === 0 ? (
            <p className="text-sm text-gray-400 italic text-center py-8">
              No messages yet. Start the conversation.
            </p>
          ) : (
            messages.map((msg, index) => {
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
                onReact: canWrite ? (emoji) => void handleToggleReaction(msg.id, emoji) : undefined,
                onReply: canWrite
                  ? () => startReply(msg.id, msg.user_uuid, msg.body, msg.gif)
                  : undefined,
                onEdit: isMe && canWrite ? () => startEdit(msg.id, msg.body) : undefined,
                onViewReadReceipts: isMe ? () => setReadReceiptsDialog(readReceipts) : undefined,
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
                      actions={
                        <MessageToolbar actions={actions} shown={tappedMessageId === msg.id} />
                      }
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
                              jumpToMessage(msg.reply_to_message_id);
                            }
                          }}
                        />
                      )}
                      <MessageAttachments
                        supabase={supabase}
                        files={files}
                        hasText={msg.body.trim() !== ""}
                      />
                      {msg.gif && (
                        <MessageGifImage gif={msg.gif} hasText={msg.body.trim() !== ""} />
                      )}
                      <MessageBody body={msg.body} members={everyone} currentUserUuid={userUuid} />
                    </MessageRow>
                  </MessageContextMenu>
                </div>
              );
            })
          )}

          {typingNames.length > 0 && (
            <div className="flex items-center gap-2 px-4 pt-2 text-xs text-gray-500 italic">
              <div className="flex gap-0.5">
                <span
                  className="animate-bounce size-1.5 rounded-full bg-gray-400"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="animate-bounce size-1.5 rounded-full bg-gray-400"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="animate-bounce size-1.5 rounded-full bg-gray-400"
                  style={{ animationDelay: "300ms" }}
                />
              </div>
              {typingNames.join(", ")} {typingNames.length === 1 ? "is" : "are"} typing…
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {showScrollToBottomButton && (
          <ScrollToBottomButton unreadCount={unreadCount} onClick={handleScrollToBottom} />
        )}
      </div>

      {canWrite && editingMessageId ? (
        <ChatComposer
          editing
          conversation={conversation}
          userUuid={userUuid}
          value={editBody}
          onChange={setEditBody}
          onSend={() => void handleSaveEdit()}
          onCancelEdit={cancelEdit}
          onTyping={emitTyping}
          sending={savingEdit}
          allowEmpty={mayBeEmpty(editingMessageId)}
        />
      ) : canWrite ? (
        <>
          {replyTarget && (
            <ChatReplyPreview
              authorName={replyTarget.authorName}
              bodyPreview={replyTarget.bodyPreview}
              onCancel={() => setReplyTarget(null)}
            />
          )}
          <ChatComposer
            conversation={conversation}
            userUuid={userUuid}
            value={body}
            onChange={setBody}
            onSend={() => void handleSend()}
            onTyping={emitTyping}
            sending={sending}
            onSendGif={(gif) => void handleSendGif(gif)}
            attachments={{
              files: pending.files,
              onAdd: (files) => void pending.add(files),
              onRemove: pending.remove,
            }}
          />
        </>
      ) : (
        <div className="px-4 py-3 border-t bg-white text-xs text-gray-500 text-center flex-shrink-0">
          Join the chat to send messages.
        </div>
      )}

      {canManageMembers && (
        <ChatMembersModal
          conversation={conversation}
          open={membersOpen}
          onOpenChange={setMembersOpen}
        />
      )}

      <MessageReadReceiptsDialog
        open={readReceiptsDialog !== null}
        onOpenChange={(open) => {
          if (!open) setReadReceiptsDialog(null);
        }}
        readers={readReceiptsDialog ?? []}
      />
    </div>
  );
}
